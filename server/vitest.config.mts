import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 60000,
    hookTimeout: 60000,
    fileParallelism: false,
    env: { NODE_ENV: 'test', MONGODB_URI: process.env.TEST_MONGODB_URI ?? 'mongodb://localhost:27017/printshop_test?replicaSet=rs0', STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: './storage-test' },
  },
});
