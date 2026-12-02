# Offline Testing Guide

1. `OfflineNetworkGuard` blocks outbound `fetch` calls during tests and simulations.
2. `InMemoryStoryStore` provides atomic multi-repository transactions with snapshot rollback.
3. `apps/inkforge-api` executes HTTP routes in-process without opening network sockets.
4. `apps/story-simulator` drives a complete 6-chapter collaborative book lifecycle offline.
