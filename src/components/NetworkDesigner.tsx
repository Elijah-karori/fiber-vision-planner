import React, { useState, useRef, useEffect } from 'react';
import { Cable, Download, Upload, Settings, Trash2, Link } from 'lucide-react';
import EquipmentLibrary from './EquipmentLibrary';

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
    if (!isDragging || selectedElement === null) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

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

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div className="flex gap-2">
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

      <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl p-6">
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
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
    </div>
  );
};

export default NetworkDesigner;
