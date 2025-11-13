import React, { useState, useRef, useEffect } from 'react';
import { Cable, Download, Upload, Settings, Trash2, Link, Sparkles, Info } from 'lucide-react';
import EquipmentLibrary from './EquipmentLibrary';
import { supabase } from '@/integrations/supabase/client';

interface Equipment {
  id: string;
  name: string;
  manufacturer: string;
  type: string;
  color: string;
  price: number;
  txPower?: number;
  rxSensitivity?: number;
  ports?: number;
  ratio?: number;
  insertionLoss?: number;
  class?: string;
}

interface NetworkElement {
  id: number;
  type: string;
  x: number;
  y: number;
  connections: number[];
  equipment: Equipment;
  calculatedPower: number;
}

interface NetworkDesignerProps {
  showNotification: (message: string, type?: 'success' | 'error' | 'info') => void;
  isPaidPlan: boolean;
}

const NetworkDesigner: React.FC<NetworkDesignerProps> = ({ showNotification, isPaidPlan }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [networkElements, setNetworkElements] = useState<NetworkElement[]>([]);
  const [selectedElement, setSelectedElement] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [showEquipmentLibrary, setShowEquipmentLibrary] = useState(false);
  const [connectionMode, setConnectionMode] = useState(false);
  const [firstSelectedForConnection, setFirstSelectedForConnection] = useState<number | null>(null);
  const [hoveredElement, setHoveredElement] = useState<number | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationResults, setOptimizationResults] = useState<any>(null);
  const [showOptimizationPanel, setShowOptimizationPanel] = useState(false);

  useEffect(() => {
    drawCanvas();
  }, [networkElements, selectedElement]);

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw connections
    networkElements.forEach(element => {
      element.connections.forEach(connectedId => {
        const connectedElement = networkElements.find(e => e.id === connectedId);
        if (connectedElement) {
          ctx.beginPath();
          ctx.strokeStyle = '#6366f1';
          ctx.lineWidth = 3;
          ctx.moveTo(element.x, element.y);
          ctx.lineTo(connectedElement.x, connectedElement.y);
          ctx.stroke();
        }
      });
    });

    // Draw elements
    networkElements.forEach(element => {
      const isSelected = selectedElement === element.id;
      
      ctx.fillStyle = element.equipment.color;
      ctx.strokeStyle = isSelected ? '#fbbf24' : '#1f2937';
      ctx.lineWidth = isSelected ? 4 : 2;
      
      ctx.beginPath();
      ctx.arc(element.x, element.y, 30, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(element.type.substring(0, 3).toUpperCase(), element.x, element.y);

      ctx.fillStyle = '#1f2937';
      ctx.font = '11px sans-serif';
      ctx.fillText(element.equipment.name.substring(0, 15), element.x, element.y + 45);
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const clickedElement = networkElements.find(el => {
      const distance = Math.sqrt(Math.pow(el.x - x, 2) + Math.pow(el.y - y, 2));
      return distance < 30;
    });

    if (connectionMode && clickedElement) {
      if (firstSelectedForConnection === null) {
        setFirstSelectedForConnection(clickedElement.id);
        showNotification('Select second element to connect', 'info');
      } else {
        if (firstSelectedForConnection !== clickedElement.id) {
          const updatedElements = networkElements.map(el => {
            if (el.id === firstSelectedForConnection) {
              return { ...el, connections: [...el.connections, clickedElement.id] };
            }
            if (el.id === clickedElement.id) {
              return { ...el, connections: [...el.connections, firstSelectedForConnection] };
            }
            return el;
          });
          setNetworkElements(updatedElements);
          showNotification('Elements connected');
        }
        setConnectionMode(false);
        setFirstSelectedForConnection(null);
      }
    } else {
      setSelectedElement(clickedElement ? clickedElement.id : null);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (connectionMode) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const clickedElement = networkElements.find(el => {
      const distance = Math.sqrt(Math.pow(el.x - x, 2) + Math.pow(el.y - y, 2));
      return distance < 30;
    });

    if (clickedElement) {
      setIsDragging(true);
      setSelectedElement(clickedElement.id);
      setDragOffset({
        x: x - clickedElement.x,
        y: y - clickedElement.y
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Find hovered element
    const hoveredEl = networkElements.find(el => {
      const distance = Math.sqrt(Math.pow(el.x - x, 2) + Math.pow(el.y - y, 2));
      return distance < 30;
    });
    setHoveredElement(hoveredEl ? hoveredEl.id : null);

    if (!isDragging || selectedElement === null) return;

    setNetworkElements(prevElements =>
      prevElements.map(el =>
        el.id === selectedElement
          ? { ...el, x: x - dragOffset.x, y: y - dragOffset.y }
          : el
      )
    );
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const addElementFromLibrary = (equipment: Equipment) => {
    const newElement: NetworkElement = {
      id: Date.now(),
      type: equipment.type,
      x: 450,
      y: 350,
      connections: [],
      equipment: equipment,
      calculatedPower: equipment.type === 'OLT' ? (equipment.txPower || 0) : 0
    };
    setNetworkElements([...networkElements, newElement]);
    setShowEquipmentLibrary(false);
    showNotification(`${equipment.name} added to canvas`);
  };

  const deleteSelectedElement = () => {
    if (selectedElement !== null) {
      setNetworkElements(prev => prev.filter(el => el.id !== selectedElement));
      setSelectedElement(null);
      showNotification('Element deleted', 'info');
    }
  };

  const calculateTotalCost = () => {
    return networkElements.reduce((sum, el) => sum + el.equipment.price, 0);
  };

  const exportDesign = () => {
    if (!isPaidPlan) {
      showNotification('Upgrade to Pro for export features', 'info');
      return;
    }
    const data = JSON.stringify(networkElements, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'network-design.json';
    a.click();
    showNotification('Design exported successfully');
  };

  const optimizeNetwork = async () => {
    if (networkElements.length === 0) {
      showNotification('Add equipment to the canvas first', 'info');
      return;
    }

    setIsOptimizing(true);
    setShowOptimizationPanel(true);
    
    try {
      const { data, error } = await supabase.functions.invoke('optimize-network', {
        body: {
          networkElements,
          coverageArea: 10,
          subscribers: 500
        }
      });

      if (error) throw error;

      setOptimizationResults(data);
      showNotification('AI optimization complete!', 'success');
    } catch (error: any) {
      console.error('Optimization error:', error);
      showNotification(error.message || 'Optimization failed', 'error');
      setShowOptimizationPanel(false);
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setShowEquipmentLibrary(true)}
            className="px-6 py-3 bg-primary text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all"
          >
            <Cable size={20} />
            Add Equipment
          </button>
          <button
            onClick={() => {
              setConnectionMode(!connectionMode);
              setFirstSelectedForConnection(null);
            }}
            className={`px-6 py-3 rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all ${
              connectionMode ? 'bg-accent text-white' : 'bg-secondary text-foreground'
            }`}
          >
            <Link size={20} />
            {connectionMode ? 'Cancel Connect' : 'Connect Mode'}
          </button>
          <button
            onClick={optimizeNetwork}
            disabled={isOptimizing || networkElements.length === 0}
            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all disabled:opacity-50"
          >
            <Sparkles size={20} className={isOptimizing ? 'animate-spin' : ''} />
            {isOptimizing ? 'Optimizing...' : 'AI Optimize'}
          </button>
          {selectedElement && (
            <button
              onClick={deleteSelectedElement}
              className="px-6 py-3 bg-destructive text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all"
            >
              <Trash2 size={20} />
              Delete
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={exportDesign}
            className="px-6 py-3 bg-success text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all"
          >
            <Download size={20} />
            Export
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Equipment List Sidebar */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-lg p-4">
          <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
            <Settings size={20} className="text-primary" />
            Equipment List
          </h3>
          <div className="space-y-2 max-h-[650px] overflow-y-auto">
            {networkElements.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No equipment added yet
              </p>
            ) : (
              networkElements.map((element) => (
                <div
                  key={element.id}
                  onClick={() => setSelectedElement(element.id)}
                  className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                    selectedElement === element.id
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: element.equipment.color }}
                    />
                    <span className="font-semibold text-sm">{element.type}</span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {element.equipment.name}
                  </p>
                  <p className="text-xs font-bold text-primary mt-1">
                    ${element.equipment.price.toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Canvas */}
        <div className="lg:col-span-3 bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl p-6 relative">
          <div className="bg-white rounded-lg shadow-lg overflow-hidden relative">
            <canvas
              ref={canvasRef}
              width={900}
              height={700}
              className="w-full cursor-crosshair"
              onClick={handleCanvasClick}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            />
            
            {/* Hover Tooltip */}
            {hoveredElement && networkElements.find(el => el.id === hoveredElement) && (
              <div className="absolute top-4 left-4 bg-white rounded-lg shadow-xl p-3 border-2 border-primary max-w-xs">
                {(() => {
                  const element = networkElements.find(el => el.id === hoveredElement);
                  if (!element) return null;
                  return (
                    <>
                      <div className="flex items-center gap-2 mb-2">
                        <div
                          className="w-4 h-4 rounded-full"
                          style={{ backgroundColor: element.equipment.color }}
                        />
                        <span className="font-bold">{element.equipment.name}</span>
                      </div>
                      <div className="text-xs space-y-1">
                        <p><strong>Type:</strong> {element.type}</p>
                        <p><strong>Manufacturer:</strong> {element.equipment.manufacturer}</p>
                        {element.equipment.txPower && (
                          <p><strong>TX Power:</strong> {element.equipment.txPower} dBm</p>
                        )}
                        {element.equipment.rxSensitivity && (
                          <p><strong>RX Sensitivity:</strong> {element.equipment.rxSensitivity} dBm</p>
                        )}
                        {element.equipment.ports && (
                          <p><strong>Ports:</strong> {element.equipment.ports}</p>
                        )}
                        {element.equipment.ratio && (
                          <p><strong>Ratio:</strong> 1:{element.equipment.ratio}</p>
                        )}
                        <p className="text-primary font-bold mt-2">
                          ${element.equipment.price.toLocaleString()}
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-blue-50 rounded-xl p-6">
          <div className="text-sm text-muted-foreground">Total Elements</div>
          <div className="text-3xl font-bold text-primary">{networkElements.length}</div>
        </div>
        <div className="bg-purple-50 rounded-xl p-6">
          <div className="text-sm text-muted-foreground">Connections</div>
          <div className="text-3xl font-bold text-accent">
            {networkElements.reduce((sum, el) => sum + el.connections.length, 0) / 2}
          </div>
        </div>
        <div className="bg-green-50 rounded-xl p-6">
          <div className="text-sm text-muted-foreground">Total Cost</div>
          <div className="text-3xl font-bold text-success">${calculateTotalCost().toLocaleString()}</div>
        </div>
      </div>

      {showEquipmentLibrary && (
        <EquipmentLibrary
          onClose={() => setShowEquipmentLibrary(false)}
          onSelect={addElementFromLibrary}
        />
      )}

      {/* Optimization Panel */}
      {showOptimizationPanel && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[80vh] overflow-hidden">
            <div className="bg-gradient-to-r from-purple-600 to-pink-600 p-6 text-white">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <Sparkles size={28} />
                  <div>
                    <h2 className="text-2xl font-bold">AI Network Optimization</h2>
                    <p className="text-sm opacity-90">Smart recommendations for your GPON design</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowOptimizationPanel(false)}
                  className="hover:bg-white/20 p-2 rounded-lg transition-all"
                >
                  <Trash2 size={24} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {isOptimizing ? (
                <div className="text-center py-12">
                  <Sparkles size={48} className="mx-auto animate-spin text-purple-600 mb-4" />
                  <p className="text-lg font-semibold">Analyzing your network design...</p>
                  <p className="text-sm text-muted-foreground">This may take a few moments</p>
                </div>
              ) : optimizationResults ? (
                <div className="space-y-6">
                  {optimizationResults.summary && (
                    <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-4 border-2 border-purple-200">
                      <h3 className="font-bold text-lg mb-2 flex items-center gap-2">
                        <Info size={20} className="text-purple-600" />
                        Overall Assessment
                      </h3>
                      <p className="text-sm">{optimizationResults.summary}</p>
                    </div>
                  )}

                  <div className="space-y-4">
                    <h3 className="font-bold text-lg">Recommendations</h3>
                    {optimizationResults.recommendations?.map((rec: any, idx: number) => (
                      <div
                        key={idx}
                        className={`rounded-xl p-4 border-l-4 ${
                          rec.priority === 'high'
                            ? 'bg-red-50 border-red-500'
                            : rec.priority === 'medium'
                            ? 'bg-yellow-50 border-yellow-500'
                            : 'bg-blue-50 border-blue-500'
                        }`}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <span className="font-bold text-sm px-2 py-1 rounded bg-white">
                            {rec.category}
                          </span>
                          <span className={`text-xs font-bold uppercase ${
                            rec.priority === 'high' ? 'text-red-600' :
                            rec.priority === 'medium' ? 'text-yellow-600' :
                            'text-blue-600'
                          }`}>
                            {rec.priority} Priority
                          </span>
                        </div>
                        <h4 className="font-semibold mb-2">{rec.description}</h4>
                        <p className="text-sm text-muted-foreground mb-2">{rec.reasoning}</p>
                        {rec.expectedImprovement && (
                          <div className="bg-white rounded-lg p-2 text-sm">
                            <strong>Expected Improvement:</strong> {rec.expectedImprovement}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12">
                  <p className="text-muted-foreground">No optimization results available</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NetworkDesigner;
