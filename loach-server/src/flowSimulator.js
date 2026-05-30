class FlowSimulator {
  constructor(config) {
    this.config = {
      width: config.width || 800,
      height: config.height || 600,
      pumpPosition: config.pumpPosition || { x: 50, y: 300 },
      pumpPower: config.pumpPower || 100,
      pumpDirection: config.pumpDirection || 0,
      deadZoneThreshold: config.deadZoneThreshold || 15,
      gridResolution: config.gridResolution || 20,
      ...config
    };
    
    this.stones = [];
    this.flowField = [];
  }

  setStones(stones) {
    this.stones = stones.map(stone => ({
      ...stone,
      centerX: stone.x + stone.width / 2,
      centerY: stone.y + stone.height / 2
    }));
  }

  isPointInStone(x, y) {
    for (const stone of this.stones) {
      if (stone.width <= 0 || stone.height <= 0) continue;
      if (x >= stone.x && x <= stone.x + stone.width &&
          y >= stone.y && y <= stone.y + stone.height) {
        const relX = (x - stone.x) / stone.width - 0.5;
        const relY = (y - stone.y) / stone.height - 0.5;
        const dist = Math.sqrt(relX * relX + relY * relY);
        if (dist < 0.5) {
          return true;
        }
      }
    }
    return false;
  }

  calculateDistanceToStone(x, y) {
    if (this.stones.length === 0) return Infinity;
    let minDist = Infinity;
    for (const stone of this.stones) {
      if (stone.width <= 0 || stone.height <= 0) continue;
      const centerX = stone.x + stone.width / 2;
      const centerY = stone.y + stone.height / 2;
      const dist = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
      const radius = Math.max(stone.width, stone.height) / 2;
      const normalizedDist = dist - radius;
      minDist = Math.min(minDist, normalizedDist);
    }
    return minDist;
  }

  calculateStoneShadow(x, y) {
    if (this.stones.length === 0) return 1;
    let shadowFactor = 1;
    const pumpX = this.config.pumpPosition.x;
    const pumpY = this.config.pumpPosition.y;

    for (const stone of this.stones) {
      if (stone.width <= 0 || stone.height <= 0) continue;
      const centerX = stone.x + stone.width / 2;
      const centerY = stone.y + stone.height / 2;

      const toPump = { x: pumpX - x, y: pumpY - y };
      const toStone = { x: centerX - x, y: centerY - y };

      const dot = toPump.x * toStone.x + toPump.y * toStone.y;
      if (dot <= 0) continue;

      const pumpDist = Math.sqrt(toPump.x ** 2 + toPump.y ** 2);
      const stoneDist = Math.sqrt(toStone.x ** 2 + toStone.y ** 2);
      if (stoneDist >= pumpDist || stoneDist < 1) continue;

      const cosAngle = dot / (pumpDist * stoneDist);
      const angle = Math.acos(Math.min(1, Math.max(-1, cosAngle)));

      const stoneRadius = Math.max(stone.width, stone.height) / 2;
      const shadowAngle = Math.atan2(stoneRadius, stoneDist);

      if (angle < shadowAngle && shadowAngle > 0) {
        const attenuation = stone.dragCoefficient * (1 - angle / shadowAngle) * 0.8;
        shadowFactor *= (1 - Math.min(attenuation, 0.95));
      }
    }
    return Math.max(shadowFactor, 0.05);
  }

  calculateBaseVelocity(x, y) {
    const pumpX = this.config.pumpPosition.x;
    const pumpY = this.config.pumpPosition.y;
    
    const dx = x - pumpX;
    const dy = y - pumpY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance < 10) {
      return { velocity: this.config.pumpPower, direction: this.config.pumpDirection };
    }

    const maxDistance = Math.sqrt(this.config.width ** 2 + this.config.height ** 2);
    const decayFactor = Math.exp(-distance / (maxDistance * 0.5));
    
    const baseVelocity = this.config.pumpPower * decayFactor;
    
    const direction = Math.atan2(dy, dx);
    
    return { velocity: baseVelocity, direction };
  }

  calculateTurbulence(x, y) {
    if (this.stones.length === 0) return 0;
    let turbulence = 0;
    for (const stone of this.stones) {
      if (stone.width <= 0 || stone.height <= 0) continue;
      const centerX = stone.x + stone.width / 2;
      const centerY = stone.y + stone.height / 2;
      const dist = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
      const radius = Math.max(stone.width, stone.height) / 2;
      
      if (dist < radius * 3 && radius > 0) {
        const wakeFactor = stone.dragCoefficient * (1 - dist / (radius * 3));
        turbulence += wakeFactor * 0.3;
      }
    }
    return Math.min(turbulence, 0.8);
  }

  simulateFlow() {
    const { width, height, gridResolution, deadZoneThreshold } = this.config;
    const flowField = [];
    
    const cols = Math.ceil(width / gridResolution);
    const rows = Math.ceil(height / gridResolution);

    for (let i = 0; i <= cols; i++) {
      for (let j = 0; j <= rows; j++) {
        const x = i * gridResolution;
        const y = j * gridResolution;

        if (x > width || y > height) continue;

        if (this.isPointInStone(x, y)) {
          flowField.push({
            x, y,
            velocity: 0,
            direction: 0,
            isDeadZone: false,
            isStone: true
          });
          continue;
        }

        const base = this.calculateBaseVelocity(x, y);
        const shadowFactor = this.calculateStoneShadow(x, y);
        const turbulence = this.calculateTurbulence(x, y);
        
        let velocity = base.velocity * shadowFactor;
        velocity = velocity * (1 - turbulence * 0.5);
        
        const distToStone = this.calculateDistanceToStone(x, y);
        if (distToStone < 20 && distToStone > 0) {
          velocity *= (0.3 + 0.7 * (distToStone / 20));
        }

        const wallDist = Math.min(x, y, width - x, height - y);
        if (wallDist < 30) {
          velocity *= (0.5 + 0.5 * (wallDist / 30));
        }

        const noise = (Math.random() - 0.5) * turbulence * base.direction;
        const direction = base.direction + noise;

        flowField.push({
          x, y,
          velocity: Math.max(0, velocity),
          direction,
          isDeadZone: velocity < deadZoneThreshold,
          isStone: false
        });
      }
    }

    this.flowField = flowField;
    return flowField;
  }

  getAnalysisResult() {
    const flowField = this.flowField.length > 0 ? this.flowField : this.simulateFlow();
    
    const validPoints = flowField.filter(p => !p.isStone);
    const velocities = validPoints.map(p => p.velocity);
    
    const deadZones = validPoints.filter(p => p.isDeadZone);
    const avgVelocity = velocities.length > 0 
      ? velocities.reduce((a, b) => a + b, 0) / velocities.length 
      : 0;
    const maxVelocity = velocities.length > 0 ? Math.max(...velocities) : 0;
    const minVelocity = velocities.length > 0 ? Math.min(...velocities) : 0;
    const deadZonePercentage = validPoints.length > 0 
      ? (deadZones.length / validPoints.length) * 100 
      : 0;

    return {
      flowField,
      deadZones,
      averageVelocity: avgVelocity,
      maxVelocity,
      minVelocity,
      deadZoneCount: deadZones.length,
      deadZonePercentage,
      stones: this.stones,
      tankConfig: this.config
    };
  }

  findBestSurfSpot() {
    const flowField = this.flowField.length > 0 ? this.flowField : this.simulateFlow();
    const pumpX = this.config.pumpPosition.x;
    const pumpY = this.config.pumpPosition.y;
    const gridRes = this.config.gridResolution;

    if (this.stones.length === 0) {
      return { found: false, reason: '没有检测到石头' };
    }

    const flowMap = new Map();
    for (const p of flowField) {
      if (p.isStone) continue;
      const key = `${Math.round(p.x / gridRes)},${Math.round(p.y / gridRes)}`;
      if (!flowMap.has(key) || p.velocity > flowMap.get(key).velocity) {
        flowMap.set(key, p);
      }
    }

    let bestStone = null;
    let bestScore = -Infinity;
    let bestImpactForce = 0;
    let bestSurfaceVelocity = 0;
    let bestFreeSpace = 0;

    for (const stone of this.stones) {
      if (stone.width <= 0 || stone.height <= 0) continue;

      const centerX = stone.x + stone.width / 2;
      const centerY = stone.y + stone.height / 2;

      const dx = centerX - pumpX;
      const dy = centerY - pumpY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < 1) continue;

      const directAngle = Math.atan2(dy, dx);
      const baseVelocity = this.calculateBaseVelocity(centerX, centerY).velocity;

      const angleDeg = ((directAngle * 180 / Math.PI) % 360 + 360) % 360;
      let facingWidth;
      if (angleDeg < 45 || angleDeg > 315 || (angleDeg > 135 && angleDeg < 225)) {
        facingWidth = stone.width;
      } else {
        facingWidth = stone.height;
      }

      const impactForce = baseVelocity * facingWidth * stone.dragCoefficient / distance;

      const sampleRadius = Math.max(stone.width, stone.height) / 2 + 15;
      let surfaceVelocitySum = 0;
      let surfacePointCount = 0;
      const sampleCount = 12;
      for (let k = 0; k < sampleCount; k++) {
        const angle = (k / sampleCount) * Math.PI * 2;
        const sx = centerX + Math.cos(angle) * sampleRadius;
        const sy = centerY + Math.sin(angle) * sampleRadius;

        if (sx < 0 || sx > this.config.width || sy < 0 || sy > this.config.height) continue;
        if (this.isPointInStone(sx, sy)) continue;

        const mapKey = `${Math.round(sx / gridRes)},${Math.round(sy / gridRes)}`;
        const pointFlow = flowMap.get(mapKey);
        if (pointFlow && pointFlow.velocity > 0) {
          surfaceVelocitySum += pointFlow.velocity;
          surfacePointCount++;
        }
      }

      const avgSurfaceVelocity = surfacePointCount > 0 ? surfaceVelocitySum / surfacePointCount : 0;

      let freeSpaceCount = 0;
      const checkRadius = Math.max(stone.width, stone.height) / 2 + 25;
      const checkSteps = 16;
      for (let k = 0; k < checkSteps; k++) {
        const angle = (k / checkSteps) * Math.PI * 2;
        const cx = centerX + Math.cos(angle) * checkRadius;
        const cy = centerY + Math.sin(angle) * checkRadius;

        if (cx < 0 || cx > this.config.width || cy < 0 || cy > this.config.height) continue;

        let blocked = false;
        for (const other of this.stones) {
          if (other.id === stone.id) continue;
          if (cx >= other.x && cx <= other.x + other.width &&
              cy >= other.y && cy <= other.y + other.height) {
            blocked = true;
            break;
          }
        }
        if (!blocked) freeSpaceCount++;
      }

      const freeSpaceRatio = freeSpaceCount / checkSteps;

      const score = impactForce * 0.4
        + avgSurfaceVelocity * 0.35
        + freeSpaceRatio * 30 * 0.25;

      if (score > bestScore && freeSpaceRatio > 0.15 && avgSurfaceVelocity > this.config.deadZoneThreshold) {
        bestScore = score;
        bestStone = stone;
        bestImpactForce = impactForce;
        bestSurfaceVelocity = avgSurfaceVelocity;
        bestFreeSpace = freeSpaceRatio;
      }
    }

    if (!bestStone) {
      return { found: false, reason: '没有找到同时满足水流充足且有空间栖息的石头' };
    }

    const bestCenterX = bestStone.x + bestStone.width / 2;
    const bestCenterY = bestStone.y + bestStone.height / 2;
    const highlightRadius = Math.max(bestStone.width, bestStone.height) / 2 + 20;

    return {
      found: true,
      stone: bestStone,
      centerX: bestCenterX,
      centerY: bestCenterY,
      highlightRadius,
      impactForce: bestImpactForce,
      surfaceVelocity: bestSurfaceVelocity,
      freeSpaceRatio: bestFreeSpace,
      score: bestScore,
      message: `最强冲浪点在 ${bestStone.id}，正面撞击力 ${bestImpactForce.toFixed(1)}，表面平均流速 ${bestSurfaceVelocity.toFixed(1)}，周围空位 ${(bestFreeSpace * 100).toFixed(0)}%`
    };
  }

  getRecommendations() {
    const result = this.getAnalysisResult();
    const recommendations = [];

    if (result.deadZonePercentage > 20) {
      recommendations.push({
        type: 'warning',
        message: `死角区域较大 (${result.deadZonePercentage.toFixed(1)}%)，建议调整冲浪泵位置或增加泵的功率`
      });
    }

    if (result.averageVelocity < this.config.deadZoneThreshold * 2) {
      recommendations.push({
        type: 'info',
        message: `平均流速较低 (${result.averageVelocity.toFixed(1)})，吸鳅可能无法获得足够的水流刺激`
      });
    }

    const largeStones = this.stones.filter(s => s.area > 10000);
    if (largeStones.length > 3) {
      recommendations.push({
        type: 'warning',
        message: `大型石头较多 (${largeStones.length}块)，可能造成较多水流死角，建议优化造景布局`
      });
    }

    const highDragStones = this.stones.filter(s => s.dragCoefficient > 1.2);
    if (highDragStones.length > 0) {
      recommendations.push({
        type: 'info',
        message: `检测到 ${highDragStones.length} 块不规则形状石头，风阻较大，建议调整朝向`
      });
    }

    if (recommendations.length === 0) {
      recommendations.push({
        type: 'success',
        message: '鱼缸水流状况良好，适合吸鳅栖息'
      });
    }

    return recommendations;
  }
}

module.exports = FlowSimulator;
