#!/bin/bash

echo "🐟 吸鳅鱼缸冲浪泵死角排查工具 - 启动脚本"
echo "=============================================="

cd "$(dirname "$0")"

cleanup() {
    echo ""
    echo "正在停止所有服务..."
    kill $CV_PID $SERVER_PID $UI_PID 2>/dev/null
    wait $CV_PID $SERVER_PID $UI_PID 2>/dev/null
    echo "所有服务已停止"
    exit 0
}

trap cleanup SIGINT SIGTERM

echo "📦 检查并安装依赖..."

echo ""
echo "--- 安装 Python 依赖 (loach-cv) ---"
cd loach-cv
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi
source venv/bin/activate
pip install -q -r requirements.txt
cd ..

echo ""
echo "--- 安装 Node.js 依赖 (loach-server) ---"
cd loach-server
npm install --silent
cd ..

echo ""
echo "--- 安装 Node.js 依赖 (loach-ui) ---"
cd loach-ui
npm install --silent
cd ..

echo ""
echo "🚀 启动所有服务..."
echo ""

echo "[1/3] 启动 CV 图像处理服务 (端口 5001)..."
cd loach-cv
source venv/bin/activate
python server.py &
CV_PID=$!
cd ..
sleep 3

echo "[2/3] 启动后端服务 (端口 3001)..."
cd loach-server
npm start &
SERVER_PID=$!
cd ..
sleep 3

echo "[3/3] 启动前端服务 (端口 3000)..."
cd loach-ui
npm run dev &
UI_PID=$!
cd ..

echo ""
echo "=============================================="
echo "✅ 所有服务已启动!"
echo ""
echo "🌐 前端地址: http://localhost:3000"
echo "🔧 后端API: http://localhost:3001"
echo "📷 CV服务: http://localhost:5001"
echo ""
echo "按 Ctrl+C 停止所有服务"
echo "=============================================="

wait
