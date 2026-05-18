# 编译 WebAssembly 模块说明

## 前置要求

安装 Emscripten SDK:

```bash
# 获取 Emscripten SDK
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk

# 安装并激活最新版本
./emsdk install latest
./emsdk activate latest

# 设置环境变量
source ./emsdk_env.sh
```

## 编译命令

```bash
cd wasm

emcc sequence_aligner.cpp \
  -O3 \
  -s WASM=1 \
  -s EXPORTED_FUNCTIONS='["_parse_fasta", "_parse_fastq", "_needleman_wunsch", "_get_base_composition", "_free_memory"]' \
  -s EXTRA_EXPORTED_RUNTIME_METHODS='["ccall", "cwrap"]' \
  -s ALLOW_MEMORY_GROWTH=1 \
  -o sequence_aligner_wasm.js
```

## 编译后文件

编译成功后会生成:
- `sequence_aligner_wasm.js` - JavaScript 胶水代码
- `sequence_aligner_wasm.wasm` - WebAssembly 二进制文件

## 在项目中使用

修改 `index.html` 中的脚本引用:

```html
<!-- 替换 -->
<script src="wasm/sequence_aligner.js"></script>

<!-- 为 -->
<script src="wasm/sequence_aligner_wasm.js"></script>
```

## 注意事项

1. 当前项目使用的是 JavaScript 模拟版本，确保无需 Wasm 即可运行
2. Wasm 版本提供更好的性能，特别是对于长序列比对
3. 如果没有 Emscripten 环境，可以继续使用 JavaScript 版本
