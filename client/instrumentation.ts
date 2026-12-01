export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerRequestAddress } = await import("./lib/request-address");

    registerRequestAddress();
  }
}
