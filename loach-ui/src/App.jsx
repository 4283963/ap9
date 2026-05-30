import React, { useState, useEffect, useRef, useCallback } from 'react'
import axios from 'axios'

function App() {
  const [loading, setLoading] = useState(false)
  const [analysisData, setAnalysisData] = useState(null)
  const [pumpPower, setPumpPower] = useState(100)
  const [deadZoneThreshold, setDeadZoneThreshold] = useState(15)
  const [pumpPosition, setPumpPosition] = useState({ x: 50, y: 300 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [bestSurfSpot, setBestSurfSpot] = useState(null)
  const [findingSpot, setFindingSpot] = useState(false)
  
  const canvasRef = useRef(null)
  const canvasWrapperRef = useRef(null)
  const fileInputRef = useRef(null)
  const animationRef = useRef(null)

  const fetchDemoData = useCallback(async () => {
    setLoading(true)
    try {
      const response = await axios.get('/api/demo')
      setAnalysisData(response.data)
    } catch (error) {
      console.error('获取演示数据失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDemoData()
  }, [fetchDemoData])

  useEffect(() => {
    if (analysisData) {
      recalculateFlow()
    }
  }, [pumpPower, deadZoneThreshold, pumpPosition])

  const recalculateFlow = async () => {
    if (!analysisData?.cv?.stones) return
    
    try {
      const response = await axios.post('/api/flow/calculate', {
        stones: analysisData.cv.stones,
        tankConfig: {
          width: analysisData.cv.tankDimensions.width,
          height: analysisData.cv.tankDimensions.height,
          pumpPosition,
          pumpPower,
          deadZoneThreshold,
          gridResolution: 20
        }
      })
      
      setAnalysisData(prev => ({
        ...prev,
        flow: response.data
      }))
    } catch (error) {
      console.error('重新计算流场失败:', error)
    }
  }

  const handleFileUpload = async (file) => {
    if (!file) return
    
    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('image', file)
      formData.append('tankConfig', JSON.stringify({
        pumpPosition,
        pumpPower,
        deadZoneThreshold
      }))
      
      const response = await axios.post('/api/full-analysis', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })
      
      setAnalysisData(response.data)
    } catch (error) {
      console.error('上传分析失败:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file && file.type.startsWith('image/')) {
      handleFileUpload(file)
    }
  }

  const handleFindBestSurfSpot = async () => {
    if (!analysisData?.cv?.stones || analysisData.cv.stones.length === 0) return
    
    setFindingSpot(true)
    setBestSurfSpot(null)
    try {
      const response = await axios.post('/api/best-surf-spot', {
        stones: analysisData.cv.stones,
        tankConfig: {
          width: analysisData.cv.tankDimensions.width,
          height: analysisData.cv.tankDimensions.height,
          pumpPosition,
          pumpPower,
          deadZoneThreshold,
          gridResolution: 20
        }
      })
      setBestSurfSpot(response.data)
    } catch (error) {
      console.error('寻找冲浪点失败:', error)
      setBestSurfSpot({ found: false, reason: '服务端计算出错，请稍后重试' })
    } finally {
      setFindingSpot(false)
    }
  }

  useEffect(() => {
    if (!analysisData?.flow?.flowField || !canvasRef.current) return
    
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const { flowField, stones, tankConfig } = analysisData.flow
    
    canvas.width = tankConfig.width || 800
    canvas.height = tankConfig.height || 600
    
    let lastTime = 0
    const targetFPS = 30
    const frameInterval = 1000 / targetFPS
    
    const safeStones = Array.isArray(stones) ? stones : []
    const safeFlowField = Array.isArray(flowField) ? flowField : []
    
    const getVelocityColor = (velocity, isDeadZone) => {
      if (isDeadZone) {
        return 'rgba(255, 100, 100, 0.4)'
      }
      const intensity = Math.min(Math.max(velocity / 100, 0), 1)
      const r = Math.floor(255 * (1 - intensity))
      const g = Math.floor(150 + 105 * intensity)
      const b = Math.floor(255 * intensity)
      return `rgba(${r}, ${g}, ${b}, ${0.1 + intensity * 0.2})`
    }
    
    const draw = (timestamp) => {
      if (timestamp - lastTime < frameInterval) {
        animationRef.current = requestAnimationFrame(draw)
        return
      }
      lastTime = timestamp
      
      ctx.fillStyle = 'rgba(10, 22, 40, 0.15)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      
      const len = safeFlowField.length
      for (let i = 0; i < len; i++) {
        const point = safeFlowField[i]
        if (!point || point.isStone) continue
        
        const intensity = Math.min(Math.max(point.velocity / 100, 0), 1)
        
        const r = Math.floor(255 * (1 - intensity))
        const g = Math.floor(150 + 105 * intensity)
        const b = Math.floor(255 * intensity)
        
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.1 + intensity * 0.2})`
        ctx.beginPath()
        ctx.arc(point.x, point.y, 6, 0, Math.PI * 2)
        ctx.fill()
        
        if (point.isDeadZone) {
          ctx.fillStyle = 'rgba(255, 100, 100, 0.35)'
          ctx.beginPath()
          ctx.arc(point.x, point.y, 10, 0, Math.PI * 2)
          ctx.fill()
        }
        
        if (point.velocity > 10 && isFinite(point.direction)) {
          const arrowLength = 4 + (point.velocity / 100) * 16
          const cosDir = Math.cos(point.direction)
          const sinDir = Math.sin(point.direction)
          const endX = point.x + cosDir * arrowLength
          const endY = point.y + sinDir * arrowLength
          
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + intensity * 0.4})`
          ctx.lineWidth = 1 + intensity * 1.5
          ctx.beginPath()
          ctx.moveTo(point.x, point.y)
          ctx.lineTo(endX, endY)
          ctx.stroke()
          
          const headLength = 3
          const headAngle = Math.PI / 6
          const cosLeft = Math.cos(point.direction - headAngle)
          const sinLeft = Math.sin(point.direction - headAngle)
          const cosRight = Math.cos(point.direction + headAngle)
          const sinRight = Math.sin(point.direction + headAngle)
          
          ctx.beginPath()
          ctx.moveTo(endX, endY)
          ctx.lineTo(endX - headLength * cosLeft, endY - headLength * sinLeft)
          ctx.lineTo(endX - headLength * cosRight, endY - headLength * sinRight)
          ctx.closePath()
          ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + intensity * 0.5})`
          ctx.fill()
        }
      }
      
      const stonesLen = safeStones.length
      for (let i = 0; i < stonesLen; i++) {
        const stone = safeStones[i]
        if (!stone || !Array.isArray(stone.contour) || stone.contour.length < 3) continue
        
        const contour = stone.contour
        if (!contour[0] || contour[0].length < 2) continue
        
        ctx.fillStyle = 'rgba(80, 80, 90, 0.75)'
        ctx.strokeStyle = 'rgba(150, 150, 160, 0.7)'
        ctx.lineWidth = 2
        
        ctx.beginPath()
        ctx.moveTo(contour[0][0], contour[0][1])
        for (let j = 1; j < contour.length; j++) {
          if (contour[j] && contour[j].length >= 2) {
            ctx.lineTo(contour[j][0], contour[j][1])
          }
        }
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        
        if (isFinite(stone.dragCoefficient)) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
          ctx.font = '10px sans-serif'
          ctx.fillText(`Cd: ${stone.dragCoefficient.toFixed(2)}`, stone.x, stone.y - 5)
        }
      }
      
      const pumpX = isFinite(pumpPosition.x) ? pumpPosition.x : 50
      const pumpY = isFinite(pumpPosition.y) ? pumpPosition.y : 300
      
      const gradient = ctx.createRadialGradient(pumpX, pumpY, 0, pumpX, pumpY, 50)
      gradient.addColorStop(0, 'rgba(255, 107, 107, 0.5)')
      gradient.addColorStop(1, 'rgba(255, 107, 107, 0)')
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(pumpX, pumpY, 50, 0, Math.PI * 2)
      ctx.fill()
      
      ctx.fillStyle = '#ff6b6b'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(pumpX, pumpY, 15, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 12px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('🌊', pumpX, pumpY)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      
      if (bestSurfSpot?.found) {
        const bsx = bestSurfSpot.centerX
        const bsy = bestSurfSpot.centerY
        const bsr = bestSurfSpot.highlightRadius
        
        const pulsePhase = (Date.now() % 2000) / 2000
        const pulseScale = 1 + Math.sin(pulsePhase * Math.PI * 2) * 0.08
        
        const glowGrad = ctx.createRadialGradient(bsx, bsy, bsr * 0.3, bsx, bsy, bsr * 1.6 * pulseScale)
        glowGrad.addColorStop(0, 'rgba(0, 170, 255, 0.25)')
        glowGrad.addColorStop(0.6, 'rgba(0, 170, 255, 0.1)')
        glowGrad.addColorStop(1, 'rgba(0, 170, 255, 0)')
        ctx.fillStyle = glowGrad
        ctx.beginPath()
        ctx.arc(bsx, bsy, bsr * 1.6 * pulseScale, 0, Math.PI * 2)
        ctx.fill()
        
        ctx.strokeStyle = 'rgba(0, 200, 255, 0.9)'
        ctx.lineWidth = 3
        ctx.setLineDash([8, 4])
        ctx.beginPath()
        ctx.arc(bsx, bsy, bsr * pulseScale, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
        
        ctx.strokeStyle = 'rgba(0, 200, 255, 0.4)'
        ctx.lineWidth = 6
        ctx.beginPath()
        ctx.arc(bsx, bsy, bsr * pulseScale, 0, Math.PI * 2)
        ctx.stroke()
        
        ctx.fillStyle = 'rgba(0, 200, 255, 0.95)'
        ctx.font = 'bold 13px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText('🏄 最强冲浪点', bsx, bsy - bsr - 8)
        ctx.font = '11px sans-serif'
        ctx.textBaseline = 'top'
        ctx.fillText(`流速 ${bestSurfSpot.surfaceVelocity?.toFixed(1)} | 空位 ${(bestSurfSpot.freeSpaceRatio * 100)?.toFixed(0)}%`, bsx, bsy + bsr + 6)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
      }
      
      animationRef.current = requestAnimationFrame(draw)
    }
    
    animationRef.current = requestAnimationFrame(draw)
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
    }
  }, [analysisData, pumpPosition, bestSurfSpot])

  const handleMouseDown = (e) => {
    setIsDragging(true)
  }

  const handleMouseMove = (e) => {
    if (!isDragging || !canvasWrapperRef.current) return
    
    const rect = canvasWrapperRef.current.getBoundingClientRect()
    const scaleX = (analysisData?.cv?.tankDimensions?.width || 800) / rect.width
    const scaleY = (analysisData?.cv?.tankDimensions?.height || 600) / rect.height
    
    const x = Math.max(0, Math.min((e.clientX - rect.left) * scaleX, analysisData?.cv?.tankDimensions?.width || 800))
    const y = Math.max(0, Math.min((e.clientY - rect.top) * scaleY, analysisData?.cv?.tankDimensions?.height || 600))
    
    setPumpPosition({ x, y })
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  return (
    <div className="app">
      <header className="header">
        <h1>🐟 吸鳅鱼缸冲浪泵死角排查工具</h1>
        <p>原生溪流缸水流分析系统 - 让每一条吸鳅都能找到满意的冲浪位</p>
      </header>

      <div className="main-container">
        <div className="canvas-container">
          <div className="canvas-header">
            <h2>🌊 鱼缸流场可视化</h2>
            <button className="btn-secondary btn" onClick={fetchDemoData} style={{ width: 'auto', margin: 0 }}>
              加载演示数据
            </button>
          </div>
          
          <div 
            className="canvas-wrapper"
            ref={canvasWrapperRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            {loading ? (
              <div className="loading">
                <div className="spinner"></div>
              </div>
            ) : (
              <canvas ref={canvasRef} id="flowCanvas"></canvas>
            )}
          </div>
          
          <div className="legend">
            <div className="legend-item">
              <div className="legend-color" style={{ background: 'rgba(0, 150, 255, 0.6)' }}></div>
              <span>低流速区域</span>
            </div>
            <div className="legend-item">
              <div className="legend-color" style={{ background: 'rgba(0, 255, 255, 0.6)' }}></div>
              <span>中流速区域</span>
            </div>
            <div className="legend-item">
              <div className="legend-color" style={{ background: 'rgba(255, 255, 255, 0.6)' }}></div>
              <span>高流速区域</span>
            </div>
            <div className="legend-item">
              <div className="legend-color" style={{ background: 'rgba(255, 100, 100, 0.6)' }}></div>
              <span>死水区 (不适合吸鳅)</span>
            </div>
            <div className="legend-item">
              <div className="legend-color" style={{ background: '#ff6b6b', borderRadius: '50%' }}></div>
              <span>冲浪泵 (可拖拽移动)</span>
            </div>
            <div className="legend-item">
              <div className="legend-color" style={{ background: 'rgba(0, 200, 255, 0.9)', borderRadius: '50%', border: '2px dashed #00c8ff' }}></div>
              <span>最强冲浪点</span>
            </div>
          </div>
        </div>

        <div className="sidebar">
          <div className="panel">
            <h3>📷 上传鱼缸照片</h3>
            <div 
              className={`upload-area ${dragOver ? 'dragover' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              <div className="upload-icon">🪨</div>
              <div className="upload-text">
                点击或拖拽上传鱼缸正面照片<br/>
                <small>支持 JPG、PNG 格式</small>
              </div>
            </div>
            <input 
              type="file" 
              ref={fileInputRef}
              className="file-input"
              accept="image/*"
              onChange={(e) => handleFileUpload(e.target.files[0])}
            />
          </div>

          <div className="panel">
            <h3>⚙️ 水流参数设置</h3>
            
            <div className="form-group">
              <label>冲浪泵功率: {pumpPower}%</label>
              <input 
                type="range" 
                min="10" 
                max="200" 
                value={pumpPower}
                onChange={(e) => setPumpPower(Number(e.target.value))}
              />
              <div className="value-display">{pumpPower}%</div>
            </div>

            <div className="form-group">
              <label>死水区阈值: {deadZoneThreshold}</label>
              <input 
                type="range" 
                min="5" 
                max="50" 
                value={deadZoneThreshold}
                onChange={(e) => setDeadZoneThreshold(Number(e.target.value))}
              />
              <div className="value-display">流速低于此值视为死角</div>
            </div>

            <div className="form-group">
              <label>💡 提示</label>
              <div style={{ fontSize: '0.85rem', color: '#8892b0', lineHeight: '1.5' }}>
                可直接在左侧画布上拖拽红色的冲浪泵图标来调整位置
              </div>
            </div>
          </div>

          <div className="panel">
            <h3>🏄 寻找最强冲浪点</h3>
            <button 
              className="btn btn-primary" 
              onClick={handleFindBestSurfSpot}
              disabled={findingSpot || !analysisData?.cv?.stones?.length}
            >
              {findingSpot ? '🔍 正在搜索...' : '🏄 一键在石头堆里寻找最强冲浪点'}
            </button>
            
            {bestSurfSpot && bestSurfSpot.found && (
              <div className="surf-spot-result">
                <div className="recommendation-item success">
                  🎯 {bestSurfSpot.message}
                </div>
                <div className="surf-spot-details">
                  <div className="surf-detail-row">
                    <span className="surf-detail-label">正面撞击力</span>
                    <span className="surf-detail-value">{bestSurfSpot.impactForce?.toFixed(1)}</span>
                  </div>
                  <div className="surf-detail-row">
                    <span className="surf-detail-label">表面平均流速</span>
                    <span className="surf-detail-value">{bestSurfSpot.surfaceVelocity?.toFixed(1)}</span>
                  </div>
                  <div className="surf-detail-row">
                    <span className="surf-detail-label">周围空位比例</span>
                    <span className="surf-detail-value">{(bestSurfSpot.freeSpaceRatio * 100)?.toFixed(0)}%</span>
                  </div>
                  <div className="surf-detail-row">
                    <span className="surf-detail-label">综合评分</span>
                    <span className="surf-detail-value highlight">{bestSurfSpot.score?.toFixed(1)}</span>
                  </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#00d4ff', marginTop: '8px', lineHeight: '1.5' }}>
                  💡 画布上亮蓝色圈圈标注的石头就是吸鳅最佳冲浪位，快把吸鳅放那去！
                </div>
              </div>
            )}
            
            {bestSurfSpot && !bestSurfSpot.found && (
              <div className="recommendation-item warning">
                😔 {bestSurfSpot.reason || '未找到合适的冲浪点'}
              </div>
            )}
          </div>

          {analysisData?.flow && (
            <div className="panel">
              <h3>📊 流场统计</h3>
              <div className="stats-grid">
                <div className="stat-item">
                  <div className="stat-value">{analysisData.flow.averageVelocity?.toFixed(1)}</div>
                  <div className="stat-label">平均流速</div>
                </div>
                <div className="stat-item">
                  <div className="stat-value">{analysisData.flow.maxVelocity?.toFixed(1)}</div>
                  <div className="stat-label">最大流速</div>
                </div>
                <div className="stat-item">
                  <div className="stat-value">{analysisData.flow.deadZoneCount || 0}</div>
                  <div className="stat-label">死水区数量</div>
                </div>
                <div className="stat-item">
                  <div className="stat-value">{analysisData.flow.deadZonePercentage?.toFixed(1)}%</div>
                  <div className="stat-label">死角占比</div>
                </div>
              </div>
            </div>
          )}

          {analysisData?.flow?.recommendations && (
            <div className="panel">
              <h3>💡 优化建议</h3>
              <div className="recommendations">
                {analysisData.flow.recommendations.map((rec, idx) => (
                  <div key={idx} className={`recommendation-item ${rec.type}`}>
                    {rec.message}
                  </div>
                ))}
              </div>
            </div>
          )}

          {analysisData?.cv?.stones && (
            <div className="panel">
              <h3>🪨 检测到的石头 ({analysisData.cv.stones.length}块)</h3>
              <div className="stone-list">
                {analysisData.cv.stones.map((stone) => (
                  <div key={stone.id} className="stone-item">
                    <div className="stone-info">
                      <div className="stone-name">🪨 {stone.id}</div>
                      <div className="stone-details">
                        风阻系数: {stone.dragCoefficient.toFixed(2)} | 
                        挡水面积: {stone.blockedArea.toFixed(0)}px²
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
