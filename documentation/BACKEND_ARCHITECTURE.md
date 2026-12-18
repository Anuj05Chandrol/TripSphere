# Backend architecture

Express routing validates inputs with Zod and exposes Swagger from the routing metadata. The auth module owns credentials, JWT sessions and role checks. The reservation module owns booking lifecycle, external pricing calls and signed payment handling. Operations handle staff-scoped settings and view queries. The inventory provider and incident modules are separate from booking mutations. PostgreSQL transactions guarantee state and audit changes stay together.
