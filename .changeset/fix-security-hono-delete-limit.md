---
"edge-matte": patch
---

Upgrade runtime `hono` to `^4.13.23` (closing upstream middleware-bypass and runtime advisories) and enforce a method-scoped 4 KiB `bodyLimit` on `DELETE /api/jobs/:id`.
