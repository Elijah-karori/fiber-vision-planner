import React, { useState, useCallback } from 'react';
import { Cable, Download, Settings, Trash2, Sparkles, Info } from 'lucide-react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  Node,
  Edge,
  Connection,
  NodeChange,
  EdgeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import EquipmentLibrary from './EquipmentLibrary';
import EquipmentNode from './EquipmentNode';
import { supabase } from '@/integrations/supabase/client';

// Cable type definitions with colors
const CABLE_TYPES = {
  'ADSS-12': { name: 'ADSS 12 Core', cores: 12, color: '#22c55e', lossPerKm: 0.25, costPerKm: 1200 },
  'ADSS-24': { name: 'ADSS 24 Core', cores: 24, color: '#3b82f6', lossPerKm: 0.22, costPerKm: 1800 },
  'ADSS-48': { name: 'ADSS 48 Core', cores: 48, color: '#8b5cf6', lossPerKm: 0.20, costPerKm: 2500 },
  'ADSS-96': { name: 'ADSS 96 Core', cores: 96, color: '#ec4899', lossPerKm: 0.18, costPerKm: 3500 },
  'Outdoor-6': { name: 'Outdoor Fiber 6 Core', cores: 6, color: '#f97316', lossPerKm: 0.28, costPerKm: 800 },
  'Outdoor-12': { name: 'Outdoor Fiber 12 Core', cores: 12, color: '#eab308', lossPerKm: 0.25, costPerKm: 1000 },
  'Drop-2': { name: 'Drop Cable 2 Core', cores: 2, color: '#06b6d4', lossPerKm: 0.35, costPerKm: 300 },
  'Drop-4': { name: 'Drop Cable 4 Core', cores: 4, color: '#14b8a6', lossPerKm: 0.32, costPerKm: 450 },
};

type CableTypeKey = keyof typeof CABLE_TYPES;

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

const nodeTypes = {
  equipment: EquipmentNode,
};

const NetworkDesigner: React.FC<NetworkDesignerProps> = ({ showNotification, isPaidPlan }) => {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [showEquipmentLibrary, setShowEquipmentLibrary] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationResults, setOptimizationResults] = useState<any>(null);
  const [showOptimizationPanel, setShowOptimizationPanel] = useState(false);
  const [selectedCableType, setSelectedCableType] = useState<CableTypeKey>('ADSS-12');

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  );

  const onConnect = useCallback(
    (params: Connection) => {
      const cable = CABLE_TYPES[selectedCableType];
      const newEdge = {
        ...params,
        type: 'smoothstep',
        animated: true,
        style: { 
          stroke: cable.color, 
          strokeWidth: 5,
          filter: `drop-shadow(0 0 4px ${cable.color})`,
        },
        data: { cableType: selectedCableType, ...cable },
        label: `${cable.name} • ${cable.cores} cores`,
        labelStyle: { 
          fill: '#1f2937', 
          fontWeight: 700, 
          fontSize: 11,
          textShadow: '0 1px 2px rgba(0,0,0,0.1)',
        },
        labelBgStyle: { 
          fill: 'white', 
          fillOpacity: 0.95,
          stroke: cable.color,
          strokeWidth: 2,
          rx: 6,
          ry: 6,
        },
        labelBgPadding: [8, 6] as [number, number],
        markerEnd: {
          type: 'arrowclosed' as const,
          color: cable.color,
          width: 20,
          height: 20,
        },
      };
      setEdges((eds) => addEdge(newEdge, eds));
      showNotification(`Connected with ${cable.name}`);
    },
    [showNotification, selectedCableType]
  );

  const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    const equipment = node.data.equipment as Equipment;
    showNotification(`Selected: ${equipment.name}`, 'info');
  }, [showNotification]);

  const addElementFromLibrary = (equipment: Equipment) => {
    const newNode: Node = {
      id: `node-${Date.now()}`,
      type: 'equipment',
      position: { x: Math.random() * 400 + 100, y: Math.random() * 300 + 100 },
      data: {
        equipment: equipment,
        calculatedPower: equipment.type === 'OLT' ? (equipment.txPower || 0) : 0,
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setShowEquipmentLibrary(false);
    showNotification(`${equipment.name} added to canvas`);
  };

  const deleteSelectedNodes = useCallback(() => {
    setNodes((nds) => nds.filter((node) => !node.selected));
    setEdges((eds) => eds.filter((edge) => {
      const sourceNode = nodes.find((n) => n.id === edge.source);
      const targetNode = nodes.find((n) => n.id === edge.target);
      return sourceNode && !sourceNode.selected && targetNode && !targetNode.selected;
    }));
    showNotification('Selected elements deleted', 'info');
  }, [nodes, showNotification]);

  const calculateTotalCost = () => {
    return nodes.reduce((sum, node) => {
      const equipment = node.data.equipment as Equipment;
      return sum + (equipment?.price || 0);
    }, 0);
  };

  const exportDesign = () => {
    if (!isPaidPlan) {
      showNotification('Upgrade to Pro for export features', 'info');
      return;
    }
    const data = JSON.stringify({ nodes, edges }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'network-design.json';
    a.click();
    showNotification('Design exported successfully');
  };

  const optimizeNetwork = async () => {
    if (nodes.length === 0) {
      showNotification('Add equipment to the canvas first', 'info');
      return;
    }

    setIsOptimizing(true);
    setShowOptimizationPanel(true);
    
    try {
      const networkElements = nodes.map(node => {
        const equipment = node.data.equipment as Equipment;
        return {
          id: node.id,
          type: equipment.type,
          x: node.position.x,
          y: node.position.y,
          connections: edges.filter(e => e.source === node.id || e.target === node.id).map(e => e.source === node.id ? e.target : e.source),
          equipment: equipment,
          calculatedPower: node.data.calculatedPower
        };
      });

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
        <div className="flex gap-2 flex-wrap items-center">
          <button
            onClick={() => setShowEquipmentLibrary(true)}
            className="px-6 py-3 bg-primary text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all"
          >
            <Cable size={20} />
            Add Equipment
          </button>
          
          {/* Cable Type Selector */}
          <div className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 border-2 border-border">
            <Cable size={16} className="text-muted-foreground" />
            <select
              value={selectedCableType}
              onChange={(e) => setSelectedCableType(e.target.value as CableTypeKey)}
              className="bg-transparent text-sm font-medium focus:outline-none cursor-pointer"
            >
              {Object.entries(CABLE_TYPES).map(([key, cable]) => (
                <option key={key} value={key}>
                  {cable.name} ({cable.cores} cores)
                </option>
              ))}
            </select>
            <div
              className="w-4 h-4 rounded-full border-2 border-white shadow"
              style={{ backgroundColor: CABLE_TYPES[selectedCableType].color }}
            />
          </div>
          
          <button
            onClick={optimizeNetwork}
            disabled={isOptimizing || nodes.length === 0}
            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all disabled:opacity-50"
          >
            <Sparkles size={20} className={isOptimizing ? 'animate-spin' : ''} />
            {isOptimizing ? 'Optimizing...' : 'AI Optimize'}
          </button>
          {nodes.some(n => n.selected) && (
            <button
              onClick={deleteSelectedNodes}
              className="px-6 py-3 bg-destructive text-white rounded-lg font-semibold flex items-center gap-2 hover:shadow-lg transition-all"
            >
              <Trash2 size={20} />
              Delete Selected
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
      
      {/* Cable Legend */}
      <div className="flex flex-wrap gap-4 bg-white rounded-lg p-4 shadow-md border border-slate-200">
        <span className="text-sm font-bold text-slate-700">Cable Types:</span>
        {Object.entries(CABLE_TYPES).map(([key, cable]) => (
          <div 
            key={key} 
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full cursor-pointer transition-all ${
              selectedCableType === key 
                ? 'ring-2 ring-offset-1' 
                : 'hover:bg-slate-50'
            }`}
            style={{ 
              backgroundColor: selectedCableType === key ? `${cable.color}15` : 'transparent',
              '--tw-ring-color': cable.color,
            } as React.CSSProperties}
            onClick={() => setSelectedCableType(key as CableTypeKey)}
          >
            <div
              className="w-8 h-2 rounded-full shadow-sm"
              style={{ 
                backgroundColor: cable.color,
                boxShadow: `0 0 6px ${cable.color}80`,
              }}
            />
            <span className="text-xs font-semibold text-slate-700">{cable.name}</span>
            <span className="text-xs text-slate-500">({cable.cores})</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Equipment List Sidebar */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-lg p-4">
          <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
            <Settings size={20} className="text-primary" />
            Equipment List
          </h3>
          <div className="space-y-2 max-h-[650px] overflow-y-auto pr-2">
            {nodes.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No equipment added yet
              </p>
            ) : (
              nodes.map((node) => {
                const equipment = node.data.equipment as Equipment;
                const powerLoss = (equipment.insertionLoss as number) || 0;
                const currentPower = (node.data.calculatedPower as number) || 0;
                return (
                  <div
                    key={node.id}
                    onClick={() => {
                      setNodes((nds) =>
                        nds.map((n) => ({
                          ...n,
                          selected: n.id === node.id,
                        }))
                      );
                    }}
                    className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                      node.selected
                        ? 'border-primary bg-primary/10'
                        : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: equipment.color }}
                      />
                      <span className="font-semibold text-sm">{equipment.type}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {equipment.name}
                    </p>
                    <div className="flex justify-between items-center mt-1">
                      <p className="text-xs font-bold text-primary">
                        ${equipment.price.toLocaleString()}
                      </p>
                    </div>
                    {powerLoss > 0 && (
                      <p className="text-xs text-yellow-600 font-medium mt-1">
                        Loss: {powerLoss} dB
                      </p>
                    )}
                    {currentPower > 0 && (
                      <p className="text-xs text-blue-600 font-medium">
                        Power: {currentPower.toFixed(2)} dBm
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* React Flow Canvas */}
        <div className="lg:col-span-3 bg-gradient-to-br from-slate-100 to-slate-200 rounded-xl overflow-hidden shadow-lg border-2 border-slate-300" style={{ height: '700px' }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            className="bg-white"
            defaultEdgeOptions={{
              type: 'smoothstep',
              animated: true,
              style: { strokeWidth: 5 },
            }}
          >
            <Background color="#94a3b8" gap={20} size={2} />
            <Controls className="bg-white rounded-lg shadow-lg border border-slate-200" />
            <MiniMap
              nodeColor={(node) => {
                const equipment = node.data.equipment as Equipment;
                return equipment.color;
              }}
              maskColor="rgba(0, 0, 0, 0.1)"
              className="bg-white border-2 border-slate-300 rounded-lg shadow-lg"
            />
          </ReactFlow>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-blue-50 rounded-xl p-6">
          <div className="text-sm text-muted-foreground">Total Elements</div>
          <div className="text-3xl font-bold text-primary">{nodes.length}</div>
        </div>
        <div className="bg-purple-50 rounded-xl p-6">
          <div className="text-sm text-muted-foreground">Connections</div>
          <div className="text-3xl font-bold text-accent">
            {edges.length}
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
