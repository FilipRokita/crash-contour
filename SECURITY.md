# Security policy

Report vulnerabilities privately through the project contact channel, when configured. Include the affected feature, impact and reproduction details using synthetic or redacted data. Keep credentials, raw event records and personal data out of the report.

FastAPI uses a read-only application role in production. Migrations and offline imports use a separate write connection. Repository examples and CI use disposable credentials and data.
