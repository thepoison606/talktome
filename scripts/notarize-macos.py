#!/usr/bin/env python3
"""Sign copies of built apps, notarize/staple them, then package a notarized DMG.

Uses an existing Developer ID Application identity and notarytool Keychain
profile. Never changes the original bundle or stores credentials in this repo.
"""
import argparse
import json
import os
from pathlib import Path
import plistlib
import subprocess
import tempfile


def run(*args, capture=False):
    return subprocess.run([str(a) for a in args], check=True, text=True,
                          stdout=subprocess.PIPE if capture else None).stdout


def notarize(archive, profile, report, keychain=None):
    extra = ['--keychain', keychain] if keychain else []
    result = run('xcrun', 'notarytool', 'submit', archive, '--keychain-profile',
                 profile, *extra, '--wait', '--output-format', 'json', capture=True)
    report.write_text(result)
    status = json.loads(result)
    if status.get('status') != 'Accepted':
        raise RuntimeError(f"Apple notarization was not accepted; see {report}")


def sign_app(app, entitlements, identity):
    sign = ['codesign', '--force', '--sign', identity, '--timestamp', '--options', 'runtime']
    # Sign nested Mach-O payloads first, including Node modules and media sidecars.
    for file in sorted(app.rglob('*')):
        if file.is_symlink() or not file.is_file():
            continue
        if 'Mach-O' in run('file', '-b', file, capture=True):
            extra = ['--entitlements', entitlements] if file.name.startswith(
                ('talktome-server', 'talktome-bridge', 'ffmpeg')) else []
            run(*sign, *extra, file)
    nested = [path for path in app.rglob('*') if path.is_dir()
              and not path.is_symlink() and path.suffix in ('.framework', '.app', '.xpc')]
    for path in sorted(nested, key=lambda path: len(path.parts), reverse=True):
        run(*sign, path)
    run(*sign, '--entitlements', entitlements, app)
    run('codesign', '--verify', '--deep', '--strict', app)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app', required=True, type=Path, action='append')
    parser.add_argument('--entitlements', required=True, type=Path, action='append')
    parser.add_argument('--output-dmg', required=True, type=Path)
    parser.add_argument('--identity', default=os.environ.get('APPLE_SIGNING_IDENTITY', ''))
    parser.add_argument('--profile', default='talktome-notary')
    parser.add_argument('--keychain', type=Path)
    args = parser.parse_args()
    apps = [app.resolve() for app in args.app]
    output = args.output_dmg.resolve()
    if any(not app.is_dir() or app.suffix != '.app' for app in apps):
        parser.error('Each --app must be an existing .app bundle')
    if len({app.name for app in apps}) != len(apps):
        parser.error('App bundle names must be distinct')
    if len(apps) != len(args.entitlements):
        parser.error('Provide one --entitlements file per --app in matching order')
    if not args.identity.startswith('Developer ID Application:'):
        parser.error('Use a Developer ID Application identity, not Apple Development/Distribution')
    identities = run('security', 'find-identity', '-v', '-p', 'codesigning', capture=True)
    if f'"{args.identity}"' not in identities:
        parser.error('The selected signing identity and private key are not available in Keychain')
    for entitlements in args.entitlements:
        with entitlements.open('rb') as file:
            if plistlib.load(file).get('com.apple.security.get-task-allow'):
                parser.error('Distribution entitlements must not enable get-task-allow')
    if output.exists():
        parser.error('Output already exists; choose a new DMG filename')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='talktome-notarize-') as temp:
        root = Path(temp)
        content = root / 'content'
        content.mkdir()
        for index, (app, entitlements) in enumerate(zip(apps, args.entitlements), start=1):
            bundle = content / app.name
            run('ditto', app, bundle)
            sign_app(bundle, entitlements, args.identity)
            archive = root / f'app-{index}.zip'
            run('ditto', '-c', '-k', '--sequesterRsrc', '--keepParent', bundle, archive)
            label = 'app' if len(apps) == 1 else f'app-{index}'
            notarize(archive, args.profile, output.with_suffix(f'.{label}-notarization.json'), args.keychain)
            run('xcrun', 'stapler', 'staple', bundle)
            run('xcrun', 'stapler', 'validate', bundle)
            run('spctl', '--assess', '--type', 'execute', '--verbose=2', bundle)
        (content / 'Applications').symlink_to('/Applications')
        volume_name = apps[0].stem if len(apps) == 1 else 'Talktome Bridge and Server'
        run('hdiutil', 'create', '-volname', volume_name, '-srcfolder', content, '-format', 'UDZO', output)
        run('codesign', '--force', '--sign', args.identity, '--timestamp', output)
        notarize(output, args.profile, output.with_suffix('.dmg-notarization.json'), args.keychain)
        run('xcrun', 'stapler', 'staple', output)
        run('xcrun', 'stapler', 'validate', output)
        run('spctl', '--assess', '--type', 'open', '--context', 'context:primary-signature', '--verbose=2', output)
    print(f'Signed, notarized and stapled: {output}')


if __name__ == '__main__':
    main()
