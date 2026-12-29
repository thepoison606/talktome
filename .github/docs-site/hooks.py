"""MkDocs hook for the Talktome docs site.

The guides in docs/ are written so their links work when browsing the repository
on GitHub. On the published site only the guides exist, so links that point
outside the published pages (../README.md, developer notes in docs/, other
folders) are rewritten to their GitHub URLs.
"""

import posixpath
import re

REPO_BLOB = "https://github.com/thepoison606/talktome/blob/main/"

LINK = re.compile(r"(\]\()([^)\s]+)(\))")
ATTR = re.compile(r'((?:href|src)=")([^"]+)(")')


def on_page_markdown(markdown, page, config, files):
    published = {f.src_uri for f in files.documentation_pages()}
    page_dir = posixpath.dirname(page.file.src_uri)

    def rewrite(match):
        target = match.group(2)
        if re.match(r"^[a-z]+:|^#|^/", target):
            return match.group(0)
        path, _, anchor = target.partition("#")
        if not path.endswith(".md"):
            return match.group(0)
        resolved = posixpath.normpath(posixpath.join(page_dir, path))
        if resolved in published:
            return match.group(0)
        if resolved.startswith("../"):
            repo_path = resolved[3:]
        else:
            repo_path = "docs/" + resolved
        url = REPO_BLOB + repo_path + (("#" + anchor) if anchor else "")
        return match.group(1) + url + match.group(3)

    markdown = LINK.sub(rewrite, markdown)
    return ATTR.sub(rewrite, markdown)
