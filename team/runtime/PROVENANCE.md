# Runtime provenance

Deployment templates originate from DIGI-UW/openelis-docker tag `3.3.0`, commit
`6fb4a9e9223f9e04cafbb916d6d5260801ba819e` (MPL-2.0; see UPSTREAM-LICENSE).

Adaptations for this disposable team-local deployment:

- Keep only certificates, PostgreSQL, backend, frontend and proxy (light mode).
- Bind proxy ports only to loopback, at 18080 and 18443. Do not publish
  DB/backend ports.
- Use project-scoped Docker names and a named database volume; no Docker socket
  mount.
- Pin every image by registry digest; see images.lock.json for original tags.
- Copy configuration into ignored .local before startup. Generate local DB/store
  secrets there.
- Generate fresh local server keys; certificate SAN covers localhost, 127.0.0.1
  and internal service names.
- Disable FHIR store and Analyzer Bridge integration, consistent with the scope
  of this exercise.
- Remove unused public example SMTP/Twilio sender values from configuration
  templates.

This is a released-image system-test baseline. It does not compile the Java
source. Use the upstream source development launcher when changing application
code.
