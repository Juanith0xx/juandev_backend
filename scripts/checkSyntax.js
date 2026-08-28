import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

const roots = [
  "server.js",
  "src",
  "database",
  "scripts",
];

const files = [];

const walk = (target) => {
  const stat =
    fs.statSync(target);

  if (stat.isFile()) {
    if (
      target.endsWith(".js") &&
      !target.endsWith(
        "checkSyntax.js"
      )
    ) {
      files.push(target);
    }

    return;
  }

  for (const entry of fs.readdirSync(target)) {
    walk(
      path.join(target, entry)
    );
  }
};

for (const root of roots) {
  if (fs.existsSync(root)) {
    walk(root);
  }
}

for (const file of files) {
  const result = spawnSync(
    process.execPath,
    ["--check", file],
    {
      stdio: "inherit",
    }
  );

  if (result.status !== 0) {
    process.exit(
      result.status || 1
    );
  }
}

console.log(
  `✅ Sintaxis validada en ${files.length} archivos JavaScript`
);
