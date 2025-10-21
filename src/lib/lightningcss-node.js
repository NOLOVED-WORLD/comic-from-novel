// 该 shim 用常量路径加载 lightningcss 原生绑定，避免 Turbopack 无法解析动态 require。
function resolveNativeBinding() {
  if (process.env.CSS_TRANSFORMER_WASM) {
    throw new Error("当前配置不支持 WASM 模式，请移除 CSS_TRANSFORMER_WASM 环境变量。");
  }

  const platform = process.platform;
  const arch = process.arch;

  if (platform === "linux") {
    const { MUSL, familySync } = require("detect-libc");
    const family = familySync();

    if (family === MUSL) {
      if (arch === "x64") return require("lightningcss-linux-x64-musl");
      if (arch === "arm64") return require("lightningcss-linux-arm64-musl");
    } else {
      if (arch === "x64") return require("lightningcss-linux-x64-gnu");
      if (arch === "arm64") return require("lightningcss-linux-arm64-gnu");
      if (arch === "arm") return require("lightningcss-linux-arm-gnueabihf");
    }
  }

  if (platform === "darwin") {
    if (arch === "arm64") return require("lightningcss-darwin-arm64");
    if (arch === "x64") return require("lightningcss-darwin-x64");
  }

  if (platform === "win32") {
    if (arch === "x64") return require("lightningcss-win32-x64-msvc");
    if (arch === "arm64") return require("lightningcss-win32-arm64-msvc");
  }

  if (platform === "freebsd" && arch === "x64") {
    return require("lightningcss-freebsd-x64");
  }

  throw new Error(`未找到适配 lightningcss 的原生绑定: ${platform}-${arch}`);
}

const binding = resolveNativeBinding();

module.exports = binding;
module.exports.browserslistToTargets = require("lightningcss/node/browserslistToTargets");
module.exports.composeVisitors = require("lightningcss/node/composeVisitors");
module.exports.Features = require("lightningcss/node/flags").Features;

