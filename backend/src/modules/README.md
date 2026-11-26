# Backend modules

Each domain module uses this structure:

```text
module-name/
  module.routes.ts
  module.controller.ts
  module.service.ts
  module.repository.ts
  module.schema.ts
```

Create modules in this order: `auth`, `users`, `teams`, `leads`, `opportunities`, `pipeline-stages`, `contacts`, `companies`, `activities`, and `reports`.

