import { defineConfig } from 'prisma/config';

// Client generation needs the schema, not a database connection. Keep
// prisma7.config.ts for deliberate migration commands that use DIRECT_URL.
export default defineConfig({ schema: 'prisma/schema.prisma' });
