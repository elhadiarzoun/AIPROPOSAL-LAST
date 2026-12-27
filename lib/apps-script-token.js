// Adds the shared secret to Apps Script URLs on the server side, so the browser never sees it.
// The Apps Script checks it against the API_TOKEN script property.

function withAppsScriptToken(urlString) {
  const token = process.env.APPS_SCRIPT_TOKEN;
  if (!token) return urlString;
  const u = new URL(urlString);
  if (u.hostname.toLowerCase() === "script.google.com") {
    u.searchParams.set("token", token);
  }
  return u.toString();
}

module.exports = { withAppsScriptToken };
