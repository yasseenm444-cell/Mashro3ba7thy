// Run: GEMINI_API_KEY=your_key node server.js   (then open http://localhost:3000)
// Serves index.html and POST /api/write (uses ./api/write.js).
const http = require("http");
const fs = require("fs");
const path = require("path");
const handler = require("./api/write.js");

const PORT = process.env.PORT || 3000;
const INDEX = path.join(__dirname, "index.html");

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 1e6) req.destroy();
    });
    req.on("end", () => resolve(data));
    req.on("error", () => resolve(""));
  });
}

const server = http.createServer(async (req, res) => {
  const url = (req.url || "/").split("?")[0];

  if (url === "/api/write") {
    req.body = await readBody(req);
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (obj) => {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(obj));
    };
    try {
      return await handler(req, res);
    } catch (e) {
      return res.status(500).json({ error: "خطأ داخلي في السيرفر." });
    }
  }

  if (url === "/" || url === "/index.html") {
    return fs.readFile(INDEX, (err, buf) => {
      if (err) {
        res.statusCode = 500;
        return res.end("index.html not found next to server.js");
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(buf);
    });
  }

  res.statusCode = 404;
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log("Server running on port " + PORT);
  if (!process.env.GEMINI_API_KEY) console.log("تنبيه: GEMINI_API_KEY مش متظبط.");
});
