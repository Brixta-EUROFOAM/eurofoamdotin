export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (
      process.env.NODE_ENV === "development" &&
      process.env.GADDA_REMOTE_DEV === "true"
    ) {
      return;
    }

    const node = await import("./instrumentation.node");
    await node.register();
  }
}
