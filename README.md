# 🐟 吸鳅鱼缸冲浪泵死角排查工具

原生溪流缸水流分析系统 - 让每一条吸鳅都能找到满意的冲浪位

## 项目简介

本工具专为养原生溪流吸鳅和爬岩鳅的鱼友设计，通过计算机视觉和流体力学模拟，分析鱼缸内的水流分布，找出不适合吸鳅栖息的死水区。

### 功能特性

- 📷 **石头识别**: 自动识别鱼缸照片中的造景石头，计算风阻系数和挡水面积
- 🌊 **流场模拟**: 基于流体力学模型模拟鱼缸内的水流分布
- 🎨 **可视化展示**: 2D动态流向图，直观显示流速、方向和死水区
- 🎮 **交互控制**: 可拖拽调整冲浪泵位置，实时调整功率参数
- 💡 **智能建议**: 根据分析结果提供造景优化建议

## 技术架构

```
loach-ui (React 前端)
    ↓
loach-server (Node.js 后端)
    ↓
loach-cv (Python 图像处理)
```

### 模块说明

#### 1. loach-cv - Python 图像处理模块

- **技术栈**: OpenCV, NumPy, Flask
- **功能**: 
  - 石头轮廓检测与分割
  - 计算每块石头的风阻系数 (Cd)
  - 计算挡水面积
- **端口**: 5001

#### 2. loach-server - Node.js 业务后端

- **技术栈**: Express, multer, axios
- **功能**:
  - 流体力学模拟引擎
  - 死水区判定
  - API接口服务
- **端口**: 3001

#### 3. loach-ui - React 前端界面

- **技术栈**: React, Vite, Canvas
- **功能**:
  - 2D流场动态可视化
  - 图片上传交互
  - 参数调节面板
- **端口**: 3000

## 快速开始

### 一键启动

```bash
./start.sh
```

脚本会自动安装所有依赖并启动三个服务。

### 手动启动

#### 1. 启动 CV 服务

```bash
cd loach-cv
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python server.py
```

#### 2. 启动后端服务

```bash
cd loach-server
npm install
npm start
```

#### 3. 启动前端

```bash
cd loach-ui
npm install
npm run dev
```

## 使用说明

1. **访问界面**: 打开浏览器访问 http://localhost:3000

2. **上传照片**: 点击或拖拽鱼缸正面照片到上传区域

3. **调整参数**:
   - 拖动红色冲浪泵图标调整位置
   - 滑动滑块调整泵的功率
   - 设置死水区流速阈值

4. **查看结果**:
   - 蓝色: 低流速区域
   - 青色: 中流速区域  
   - 白色: 高流速区域
   - 红色: 死水区 (不适合吸鳅栖息)

5. **优化建议**: 参考右侧面板的智能建议调整造景

## API 接口

### loach-server

- `GET /api/demo` - 获取演示数据
- `POST /api/analyze/image` - 分析图片中的石头
- `POST /api/flow/calculate` - 计算流场
- `POST /api/full-analysis` - 完整分析流程

### loach-cv

- `GET /health` - 健康检查
- `POST /analyze` - 分析图片中的石头
- `POST /visualize` - 可视化石头检测结果
- `GET /demo` - 演示数据

## 关于吸鳅的水流需求

吸鳅和爬岩鳅原产于溪流环境，需要较强的水流：

- **适宜流速**: 中等至较强水流
- **原因**: 
  - 模拟自然溪流环境
  - 帮助保持高溶氧量
  - 利于其自然习性（趴在岩石上觅食）
- **避免**: 
  - 完全静止的死水区
  - 水流过强的冲击区

## 项目结构

```
.
├── loach-cv/              # Python 图像处理模块
│   ├── server.py         # Flask API 服务
│   ├── stone_detector.py # 石头检测算法
│   └── requirements.txt
├── loach-server/          # Node.js 后端
│   ├── src/
│   │   ├── server.js     # Express 服务
│   │   └── flowSimulator.js  # 流场模拟器
│   └── package.json
├── loach-ui/             # React 前端
│   ├── src/
│   │   ├── App.jsx       # 主组件
│   │   ├── main.jsx      # 入口文件
│   │   └── styles.css    # 样式
│   └── package.json
├── shared/               # 共享类型定义
└── start.sh              # 一键启动脚本
```

## 许可证

MIT License
