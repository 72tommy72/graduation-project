/**
 * Starts one MongoDB server for the whole test run (mongodb-memory-server downloads a real
 * `mongod` binary on first use and caches it). Set TEST_MONGODB_URI to use an existing server
 * instead, e.g. a local MongoDB or a CI service container.
 */
export default async function setup({ provide }) {
  if (process.env.TEST_MONGODB_URI) {
    provide('mongoUri', process.env.TEST_MONGODB_URI);
    return undefined;
  }

  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const server = await MongoMemoryServer.create();
  provide('mongoUri', server.getUri());

  return async () => {
    await server.stop();
  };
}
