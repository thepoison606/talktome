use reqwest::{redirect::Policy, tls::TlsInfo, Client, ClientBuilder, Url};
use rustls::{
    client::{
        danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
        WebPkiServerVerifier,
    },
    pki_types::{CertificateDer, ServerName, UnixTime},
    CertificateError, ClientConfig, DigitallySignedStruct, Error, RootCertStore, SignatureScheme,
};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{sync::Arc, time::Duration};

const MAX_CERTIFICATE_BYTES: usize = 16 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(8);

#[derive(Debug)]
struct ExactCertificateVerifier {
    certificate: CertificateDer<'static>,
    webpki: Arc<WebPkiServerVerifier>,
}

impl ServerCertVerifier for ExactCertificateVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        server_name: &ServerName<'_>,
        ocsp_response: &[u8],
        now: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        if end_entity.as_ref() != self.certificate.as_ref() {
            return Err(Error::InvalidCertificate(
                CertificateError::ApplicationVerificationFailure,
            ));
        }
        self.webpki
            .verify_server_cert(end_entity, intermediates, server_name, ocsp_response, now)
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        self.webpki.verify_tls12_signature(message, cert, dss)
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        self.webpki.verify_tls13_signature(message, cert, dss)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.webpki.supported_verify_schemes()
    }
}

fn direct_https_client() -> ClientBuilder {
    Client::builder()
        .https_only(true)
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(5))
}

pub fn pinned_client(certificate_hex: &str) -> Result<Client, String> {
    if certificate_hex.len() > MAX_CERTIFICATE_BYTES * 2 {
        return Err("The trusted TLS certificate is too large.".into());
    }
    let certificate = CertificateDer::from(
        hex::decode(certificate_hex).map_err(|_| "The trusted TLS certificate is invalid.")?,
    );
    let mut roots = RootCertStore::empty();
    roots
        .add(certificate.clone())
        .map_err(|_| "The trusted TLS certificate is invalid.")?;
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let webpki = WebPkiServerVerifier::builder_with_provider(Arc::new(roots), provider.clone())
        .build()
        .map_err(|err| format!("Could not configure TLS certificate verification: {err}"))?;
    let tls = ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|err| format!("Could not configure TLS protocol versions: {err}"))?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(ExactCertificateVerifier {
            certificate,
            webpki,
        }))
        .with_no_client_auth();
    direct_https_client()
        .use_preconfigured_tls(tls)
        .build()
        .map_err(|err| format!("Could not configure trusted TLS certificate: {err}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CertificateProbe {
    certificate: String,
    sha256: String,
}

pub async fn probe(server_url: &str) -> Result<CertificateProbe, String> {
    let server = Url::parse(server_url).map_err(|_| "Server URL is invalid")?;
    if server.scheme() != "https" {
        return Err("Certificate verification requires HTTPS.".into());
    }
    let health_url = format!("{server_url}/api/v1/health");
    // This discovery request carries no credentials and never follows redirects.
    let discovery = direct_https_client()
        .danger_accept_invalid_certs(true)
        .tls_info(true)
        .build()
        .map_err(|err| format!("Could not configure the TLS certificate probe: {err}"))?;
    let response = discovery
        .get(&health_url)
        .timeout(REQUEST_TIMEOUT)
        .send()
        .await
        .map_err(|err| request_error("Could not read the server certificate", err))?;
    let certificate = response
        .extensions()
        .get::<TlsInfo>()
        .and_then(TlsInfo::peer_certificate)
        .filter(|cert| cert.len() <= MAX_CERTIFICATE_BYTES)
        .ok_or("The server did not present a supported TLS certificate.")?;
    let certificate_hex = hex::encode(certificate);
    // Prove the presented leaf can pass hostname, validity and handshake checks
    // without relaxing TLS verification or sending any credentials.
    pinned_client(&certificate_hex)?
        .get(health_url)
        .timeout(REQUEST_TIMEOUT)
        .send()
        .await
        .map_err(|err| request_error("Could not verify the presented certificate", err))?;
    Ok(CertificateProbe {
        certificate: certificate_hex,
        sha256: hex::encode(Sha256::digest(certificate)),
    })
}

pub fn request_error(context: &str, error: reqwest::Error) -> String {
    let mut cause = std::error::Error::source(&error);
    while let Some(source) = cause {
        if let Some(Error::InvalidCertificate(reason)) = source.downcast_ref::<Error>() {
            return format!(
                "TLS certificate verification failed: {reason}. Check the server certificate."
            );
        }
        cause = source
            .downcast_ref::<std::io::Error>()
            .and_then(|io| io.get_ref())
            .map(|inner| inner as &dyn std::error::Error)
            .or_else(|| source.source());
    }
    format!("{context}: {error}")
}
