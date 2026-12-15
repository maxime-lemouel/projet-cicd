import { createServer } from "node:http";

const version = process.env.APP_VERSION ?? "dev";
const port = Number(process.env.PORT ?? 3000);

const server = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.url === "/health") {
    if (version.includes("bad")) res.statusCode = 503;
    res.end(JSON.stringify({ status: "ok", version }));
    return;
  }
  res.end(JSON.stringify({ app: "cicd-demo", version }));
});

server.listen(port, "0.0.0.0", () => {
  console.log(`cicd-demo ${version} écoute sur ${port}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
