const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FlowSimulator = require('./flowSimulator');

const app = express();
const PORT = process.env.PORT || 3001;
const CV_SERVICE_URL = process.env.CV_SERVICE_URL || 'http://localhost:5001';

app.use(cors());
app.use(express.json());

const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'loach-server' });
});

app.post('/api/analyze/image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '没有上传图片' });
    }

    const FormData = require('form-data');
    const formData = new FormData();
    formData.append('image', req.file.buffer, {
      filename: req.file.originalname,
      contentType: req.file.mimetype
    });

    const cvResponse = await axios.post(`${CV_SERVICE_URL}/analyze`, formData, {
      headers: formData.getHeaders()
    });

    res.json(cvResponse.data);
  } catch (error) {
    console.error('CV服务调用失败:', error.message);
    
    const demoStones = generateDemoStones();
    res.json({
      stones: demoStones,
      tankDimensions: { width: 800, height: 600 },
      imageWidth: 800,
      imageHeight: 600,
      note: 'CV服务不可用，返回演示数据'
    });
  }
});

app.post('/api/flow/calculate', (req, res) => {
  try {
    const { stones, tankConfig } = req.body;

    if (!stones || !Array.isArray(stones)) {
      return res.status(400).json({ error: '缺少石头数据' });
    }

    const config = {
      width: tankConfig?.width || 800,
      height: tankConfig?.height || 600,
      pumpPosition: tankConfig?.pumpPosition || { x: 50, y: 300 },
      pumpPower: tankConfig?.pumpPower || 100,
      pumpDirection: tankConfig?.pumpDirection || 0,
      deadZoneThreshold: tankConfig?.deadZoneThreshold || 15,
      gridResolution: tankConfig?.gridResolution || 20
    };

    const simulator = new FlowSimulator(config);
    simulator.setStones(stones);
    simulator.simulateFlow();

    const result = simulator.getAnalysisResult();
    const recommendations = simulator.getRecommendations();

    res.json({
      ...result,
      recommendations
    });
  } catch (error) {
    console.error('流场计算失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/full-analysis', upload.single('image'), async (req, res) => {
  try {
    const tankConfig = req.body.tankConfig ? JSON.parse(req.body.tankConfig) : {};
    
    let cvResult;
    
    if (req.file) {
      try {
        const FormData = require('form-data');
        const formData = new FormData();
        formData.append('image', req.file.buffer, {
          filename: req.file.originalname,
          contentType: req.file.mimetype
        });

        const cvResponse = await axios.post(`${CV_SERVICE_URL}/analyze`, formData, {
          headers: formData.getHeaders()
        });
        cvResult = cvResponse.data;
      } catch (cvError) {
        console.warn('CV服务调用失败，使用演示数据:', cvError.message);
        cvResult = {
          stones: generateDemoStones(),
          tankDimensions: { width: 800, height: 600 },
          imageWidth: 800,
          imageHeight: 600
        };
      }
    } else {
      cvResult = {
        stones: generateDemoStones(),
        tankDimensions: { width: 800, height: 600 },
        imageWidth: 800,
        imageHeight: 600
      };
    }

    const config = {
      width: tankConfig.width || cvResult.tankDimensions.width || 800,
      height: tankConfig.height || cvResult.tankDimensions.height || 600,
      pumpPosition: tankConfig.pumpPosition || { x: 50, y: 300 },
      pumpPower: tankConfig.pumpPower || 100,
      pumpDirection: tankConfig.pumpDirection || 0,
      deadZoneThreshold: tankConfig.deadZoneThreshold || 15,
      gridResolution: tankConfig.gridResolution || 20
    };

    const simulator = new FlowSimulator(config);
    simulator.setStones(cvResult.stones);
    simulator.simulateFlow();

    const flowResult = simulator.getAnalysisResult();
    const recommendations = simulator.getRecommendations();

    res.json({
      cv: cvResult,
      flow: {
        ...flowResult,
        recommendations
      }
    });
  } catch (error) {
    console.error('完整分析失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/best-surf-spot', (req, res) => {
  try {
    const { stones, tankConfig } = req.body;

    if (!stones || !Array.isArray(stones) || stones.length === 0) {
      return res.status(400).json({ error: '缺少石头数据' });
    }

    const config = {
      width: tankConfig?.width || 800,
      height: tankConfig?.height || 600,
      pumpPosition: tankConfig?.pumpPosition || { x: 50, y: 300 },
      pumpPower: tankConfig?.pumpPower || 100,
      pumpDirection: tankConfig?.pumpDirection || 0,
      deadZoneThreshold: tankConfig?.deadZoneThreshold || 15,
      gridResolution: tankConfig?.gridResolution || 20
    };

    const simulator = new FlowSimulator(config);
    simulator.setStones(stones);
    simulator.simulateFlow();

    const result = simulator.findBestSurfSpot();

    res.json(result);
  } catch (error) {
    console.error('寻找冲浪点失败:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/demo', (req, res) => {
  const stones = generateDemoStones();
  
  const simulator = new FlowSimulator({
    width: 800,
    height: 600,
    pumpPosition: { x: 50, y: 300 },
    pumpPower: 100,
    deadZoneThreshold: 15,
    gridResolution: 20
  });
  
  simulator.setStones(stones);
  simulator.simulateFlow();
  
  const flowResult = simulator.getAnalysisResult();
  const recommendations = simulator.getRecommendations();

  res.json({
    cv: {
      stones,
      tankDimensions: { width: 800, height: 600 },
      imageWidth: 800,
      imageHeight: 600
    },
    flow: {
      ...flowResult,
      recommendations
    }
  });
});

function generateDemoStones() {
  return [
    {
      id: 'stone_1',
      x: 150,
      y: 200,
      width: 160,
      height: 160,
      area: 20000,
      dragCoefficient: 0.47,
      blockedArea: 16000,
      contour: generateCircleContour(230, 280, 80)
    },
    {
      id: 'stone_2',
      x: 400,
      y: 150,
      width: 200,
      height: 120,
      area: 18000,
      dragCoefficient: 0.8,
      blockedArea: 14000,
      contour: generateEllipseContour(500, 210, 100, 60, 30)
    },
    {
      id: 'stone_3',
      x: 300,
      y: 380,
      width: 130,
      height: 120,
      area: 15000,
      dragCoefficient: 1.2,
      blockedArea: 12000,
      contour: generateRectContour(300, 380, 130, 120)
    },
    {
      id: 'stone_4',
      x: 600,
      y: 400,
      width: 100,
      height: 80,
      area: 7000,
      dragCoefficient: 0.6,
      blockedArea: 5500,
      contour: generateCircleContour(650, 440, 45)
    }
  ];
}

function generateCircleContour(cx, cy, r) {
  const points = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return points;
}

function generateEllipseContour(cx, cy, rx, ry, rotation) {
  const points = [];
  const rot = rotation * Math.PI / 180;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const x = Math.cos(angle) * rx;
    const y = Math.sin(angle) * ry;
    points.push([
      cx + x * Math.cos(rot) - y * Math.sin(rot),
      cy + x * Math.sin(rot) + y * Math.cos(rot)
    ]);
  }
  return points;
}

function generateRectContour(x, y, w, h) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h]
  ];
}

app.listen(PORT, () => {
  console.log(`Loach Server 运行在 http://localhost:${PORT}`);
  console.log(`CV 服务地址: ${CV_SERVICE_URL}`);
});
