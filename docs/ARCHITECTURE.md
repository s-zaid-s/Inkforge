# InkForge Architecture

InkForge uses **Hexagonal Architecture (Ports & Adapters)** across 11 backend TypeScript workspaces:

```
apps/inkforge-api & apps/story-simulator
   └── @inkforge/client
          └── @inkforge/story-services
                 ├── @inkforge/vcs-engine        ──► ports, core
                 ├── @inkforge/canon-engine      ──► ports, core
                 ├── @inkforge/review-engine     ──► core
                 ├── @inkforge/publisher-engine  ──► canon-engine, ports, core
                 └── @inkforge/ports             ──► core
```
