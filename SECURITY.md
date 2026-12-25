# Security

Please report problems privately through **Security > Report a vulnerability** on GitHub, not in a public issue.

How the app protects a teacher's computer:

- It listens on 127.0.0.1 and refuses any other address without a password.
- Without a password it answers only requests addressed to localhost that did not come through a proxy, and blocks requests from other websites.
- API keys are stored in a file only your user account can read, and are never sent to the browser. Changing a service's address clears its saved key.
- `/mcp` needs its own random key.
