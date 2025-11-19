import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapPin, Ruler, DollarSign, Zap, Search, X } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';

interface GISMappingProps {
  showNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface NetworkNode {
  id: string;
  type: string;
  name: string;
  lat: number;
  lng: number;
  loss: number;
  price: number;
}

interface CableType {
  id: string;
  name: string;
  cores: number;
  lossPerKm: number;
  costPerKm: number;
  color: string;
  compatibleWith: string[];
}

interface NetworkConnection {
  from: string;
  to: string;
  distance: number;
  powerLoss: number;
  cost: number;
  cableType: CableType;
}

const GISMapping = ({ showNotification }: GISMappingProps) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [nodes, setNodes] = useState<NetworkNode[]>([]);
  const [connections, setConnections] = useState<NetworkConnection[]>([]);
  const [isPlacingNode, setIsPlacingNode] = useState(false);
  const [selectedNodeType, setSelectedNodeType] = useState('OLT');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [connectionMode, setConnectionMode] = useState<'sequential' | 'star' | 'manual'>('sequential');
  const [selectedNodesForConnection, setSelectedNodesForConnection] = useState<string[]>([]);
  const [selectedConnection, setSelectedConnection] = useState<NetworkConnection | null>(null);
  const [connectionPopupPosition, setConnectionPopupPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedCableType, setSelectedCableType] = useState<string>('adss-24');
  const [editingNode, setEditingNode] = useState<NetworkNode | null>(null);
  const [nodePopupPosition, setNodePopupPosition] = useState<{ x: number; y: number } | null>(null);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [showValidation, setShowValidation] = useState(false);
  const markers = useRef<maplibregl.Marker[]>([]);
  const searchMarker = useRef<maplibregl.Marker | null>(null);

  const CABLE_TYPES: Record<string, CableType> = {
    'adss-12': {
      id: 'adss-12',
      name: 'ADSS 12-Core',
      cores: 12,
      lossPerKm: 0.22,
      costPerKm: 1200,
      color: '#3b82f6',
      compatibleWith: ['OLT', 'Splitter', 'ONU'],
    },
    'adss-24': {
      id: 'adss-24',
      name: 'ADSS 24-Core',
      cores: 24,
      lossPerKm: 0.25,
      costPerKm: 1500,
      color: '#10b981',
      compatibleWith: ['OLT', 'Splitter'],
    },
    'adss-48': {
      id: 'adss-48',
      name: 'ADSS 48-Core',
      cores: 48,
      lossPerKm: 0.28,
      costPerKm: 2000,
      color: '#f59e0b',
      compatibleWith: ['OLT', 'Splitter'],
    },
    'outdoor-fiber': {
      id: 'outdoor-fiber',
      name: 'Outdoor Fiber Cable',
      cores: 6,
      lossPerKm: 0.3,
      costPerKm: 800,
      color: '#8b5cf6',
      compatibleWith: ['Splitter', 'ONU'],
    },
    'indoor-fiber': {
      id: 'indoor-fiber',
      name: 'Indoor Fiber Cable',
      cores: 4,
      lossPerKm: 0.35,
      costPerKm: 500,
      color: '#ec4899',
      compatibleWith: ['ONU'],
    },
  };

  const EQUIPMENT_PRICES: Record<string, number> = {
    OLT: 5000,
    Splitter: 200,
    ONU: 150,
  };

  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    // Initialize map with OpenStreetMap tiles
    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'osm',
            type: 'raster',
            source: 'osm',
          },
        ],
      },
      center: [-0.1276, 51.5074], // London
      zoom: 13,
    });

    map.current.addControl(new maplibregl.NavigationControl(), 'top-right');

    return () => {
      markers.current.forEach(marker => marker.remove());
      searchMarker.current?.remove();
      map.current?.remove();
    };
  }, []);

  const addNode = useCallback((lat: number, lng: number) => {
    const nodeId = `node-${Date.now()}`;
    const equipmentPrice = EQUIPMENT_PRICES[selectedNodeType] || 0;
    
    const newNode: NetworkNode = {
      id: nodeId,
      type: selectedNodeType,
      name: `${selectedNodeType}-${nodes.length + 1}`,
      lat,
      lng,
      loss: 0,
      price: equipmentPrice,
    };

    // Create marker
    const el = document.createElement('div');
    el.className = 'custom-marker';
    el.style.cssText = `
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: ${selectedNodeType === 'OLT' ? '#3b82f6' : selectedNodeType === 'Splitter' ? '#10b981' : '#f59e0b'};
      border: 3px solid white;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-weight: bold;
      font-size: 10px;
    `;
    el.textContent = selectedNodeType[0];
    
    // Add click handler for node interaction
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (connectionMode === 'manual') {
        selectNodeForConnection(nodeId);
      } else {
        // Show edit options
        const rect = (e.target as HTMLElement).getBoundingClientRect();
        setNodePopupPosition({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
        setEditingNode(newNode);
      }
    });

    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([lng, lat])
      .setPopup(
        new maplibregl.Popup({ offset: 25 }).setHTML(
          `<strong>${newNode.name}</strong><br/>
          Type: ${newNode.type}<br/>
          Price: $${equipmentPrice.toLocaleString()}`
        )
      )
      .addTo(map.current!);

    markers.current.push(marker);
    setNodes(prev => [...prev, newNode]);
    setIsPlacingNode(false);
    
    showNotification(`${selectedNodeType} placed on map`, 'success');
  }, [selectedNodeType, nodes.length]);

  // Separate useEffect for click handler that depends on isPlacingNode
  useEffect(() => {
    if (!map.current) return;

    const handleMapClick = (e: maplibregl.MapMouseEvent) => {
      if (isPlacingNode) {
        addNode(e.lngLat.lat, e.lngLat.lng);
      }
    };

    map.current.on('click', handleMapClick);

    return () => {
      map.current?.off('click', handleMapClick);
    };
  }, [isPlacingNode, addNode]);

  useEffect(() => {
    if (map.current) {
      map.current.getCanvas().style.cursor = isPlacingNode ? 'crosshair' : '';
    }
  }, [isPlacingNode]);

  const searchLocation = async () => {
    if (!searchQuery.trim() || !map.current) return;
    
    setIsSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`
      );
      const data = await response.json();
      
      if (data && data.length > 0) {
        const { lat, lon, display_name } = data[0];
        
        // Remove previous search marker if exists
        if (searchMarker.current) {
          searchMarker.current.remove();
        }
        
        // Create search result marker
        const el = document.createElement('div');
        el.style.cssText = `
          width: 40px;
          height: 40px;
          background: hsl(var(--destructive));
          border: 3px solid white;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        `;
        
        searchMarker.current = new maplibregl.Marker({ element: el })
          .setLngLat([parseFloat(lon), parseFloat(lat)])
          .setPopup(new maplibregl.Popup().setHTML(`
            <div style="padding: 8px;">
              <strong>Search Result</strong><br/>
              ${display_name}
            </div>
          `))
          .addTo(map.current);
        
        // Fly to location
        map.current.flyTo({
          center: [parseFloat(lon), parseFloat(lat)],
          zoom: 15,
          duration: 2000
        });
        
        showNotification(`Found: ${display_name}`, 'success');
      } else {
        showNotification('Location not found', 'error');
      }
    } catch (error) {
      showNotification('Search failed', 'error');
      console.error('Search error:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    // Haversine formula for real-world distance
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const drawConnection = useCallback((fromId: string, toId: string) => {
    const from = nodes.find(n => n.id === fromId);
    const to = nodes.find(n => n.id === toId);
    
    if (!from || !to || !map.current) return;

    const lineId = `line-${fromId}-${toId}`;
    
    // Check if connection already exists
    if (map.current.getSource(lineId)) return;

    const cableType = CABLE_TYPES[selectedCableType];
    
    // Validate cable compatibility
    if (!cableType.compatibleWith.includes(from.type) || !cableType.compatibleWith.includes(to.type)) {
      showNotification(`${cableType.name} is not compatible with ${from.type} or ${to.type}`, 'error');
      return;
    }

    const distance = calculateDistance(from.lat, from.lng, to.lat, to.lng);
    const powerLoss = distance * cableType.lossPerKm;
    const cost = distance * cableType.costPerKm;

    const connection: NetworkConnection = {
      from: fromId,
      to: toId,
      distance,
      powerLoss,
      cost,
      cableType,
    };

    // Add to connections state
    setConnections(prev => [...prev, connection]);

    // Draw line on map
    map.current.addSource(lineId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {
          from: fromId,
          to: toId,
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [from.lng, from.lat],
            [to.lng, to.lat],
          ],
        },
      },
    });

    map.current.addLayer({
      id: lineId,
      type: 'line',
      source: lineId,
      layout: {
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': cableType.color,
        'line-width': 3,
      },
    });

    // Add click handler to the line
    map.current.on('click', lineId, (e) => {
      if (e.originalEvent.target instanceof HTMLElement) {
        const rect = e.originalEvent.target.getBoundingClientRect();
        setConnectionPopupPosition({
          x: e.originalEvent.clientX - rect.left,
          y: e.originalEvent.clientY - rect.top,
        });
      }
      setSelectedConnection(connection);
    });

    // Change cursor on hover
    map.current.on('mouseenter', lineId, () => {
      if (map.current) {
        map.current.getCanvas().style.cursor = 'pointer';
      }
    });

    map.current.on('mouseleave', lineId, () => {
      if (map.current) {
        map.current.getCanvas().style.cursor = '';
      }
    });
  }, [nodes]);

  const connectTwoNodes = useCallback((fromId: string, toId: string) => {
    drawConnection(fromId, toId);
    showNotification('Nodes connected', 'success');
  }, [drawConnection]);

  const selectNodeForConnection = useCallback((nodeId: string) => {
    if (connectionMode !== 'manual') return;
    
    setSelectedNodesForConnection(prev => {
      if (prev.includes(nodeId)) {
        // Deselect
        return prev.filter(id => id !== nodeId);
      } else if (prev.length < 2) {
        // Select (max 2 nodes)
        const newSelection = [...prev, nodeId];
        if (newSelection.length === 2) {
          // Auto-connect when 2 nodes are selected
          connectTwoNodes(newSelection[0], newSelection[1]);
          return [];
        }
        return newSelection;
      }
      return prev;
    });
  }, [connectionMode, connectTwoNodes]);

  const deleteNode = useCallback((nodeId: string) => {
    // Remove all connections associated with this node
    const nodeConnections = connections.filter(c => c.from === nodeId || c.to === nodeId);
    nodeConnections.forEach(conn => {
      const layerId = `line-${conn.from}-${conn.to}`;
      if (map.current?.getLayer(layerId)) {
        map.current.removeLayer(layerId);
        map.current.removeSource(layerId);
      }
    });
    
    // Remove marker
    const markerIndex = markers.current.findIndex(m => {
      const lngLat = m.getLngLat();
      const node = nodes.find(n => n.id === nodeId);
      return node && lngLat.lat === node.lat && lngLat.lng === node.lng;
    });
    
    if (markerIndex !== -1) {
      markers.current[markerIndex].remove();
      markers.current.splice(markerIndex, 1);
    }
    
    // Update state
    setNodes(prev => prev.filter(n => n.id !== nodeId));
    setConnections(prev => prev.filter(c => c.from !== nodeId && c.to !== nodeId));
    setEditingNode(null);
    setNodePopupPosition(null);
    showNotification('Node deleted', 'info');
  }, [nodes, connections]);

  const updateNodeType = useCallback((nodeId: string, newType: string) => {
    setNodes(prev => prev.map(n => 
      n.id === nodeId 
        ? { ...n, type: newType, name: `${newType}-${nodes.findIndex(node => node.id === nodeId) + 1}`, price: EQUIPMENT_PRICES[newType] || 0 }
        : n
    ));
    
    // Update marker
    const markerIndex = markers.current.findIndex(m => {
      const lngLat = m.getLngLat();
      const node = nodes.find(n => n.id === nodeId);
      return node && lngLat.lat === node.lat && lngLat.lng === node.lng;
    });
    
    if (markerIndex !== -1) {
      const marker = markers.current[markerIndex];
      const el = marker.getElement();
      el.style.background = newType === 'OLT' ? '#3b82f6' : newType === 'Splitter' ? '#10b981' : '#f59e0b';
      el.textContent = newType[0];
      
      const node = nodes.find(n => n.id === nodeId);
      if (node) {
        marker.setPopup(
          new maplibregl.Popup({ offset: 25 }).setHTML(
            `<strong>${newType}-${nodes.findIndex(n => n.id === nodeId) + 1}</strong><br/>
            Type: ${newType}<br/>
            Price: $${(EQUIPMENT_PRICES[newType] || 0).toLocaleString()}`
          )
        );
      }
    }
    
    setEditingNode(null);
    setNodePopupPosition(null);
    showNotification(`Node updated to ${newType}`, 'success');
  }, [nodes]);

  const deleteConnection = useCallback((conn: NetworkConnection) => {
    const layerId = `line-${conn.from}-${conn.to}`;
    if (map.current?.getLayer(layerId)) {
      map.current.removeLayer(layerId);
      map.current.removeSource(layerId);
    }
    setConnections(prev => prev.filter(c => c.from !== conn.from || c.to !== conn.to));
    setSelectedConnection(null);
    setConnectionPopupPosition(null);
    showNotification('Connection deleted', 'info');
  }, []);

  const validateNetwork = useCallback(() => {
    const warnings: string[] = [];
    
    // Find all OLTs and ONUs
    const olts = nodes.filter(n => n.type === 'OLT');
    const onus = nodes.filter(n => n.type === 'ONU');
    const splitters = nodes.filter(n => n.type === 'Splitter');
    
    // Check if we have at least one OLT
    if (olts.length === 0 && nodes.length > 0) {
      warnings.push('⚠️ No OLT found - network requires at least one OLT as power source');
    }
    
    // Check for isolated nodes (nodes with no connections)
    nodes.forEach(node => {
      const hasConnection = connections.some(
        conn => conn.from === node.id || conn.to === node.id
      );
      if (!hasConnection && nodes.length > 1) {
        warnings.push(`🔴 Isolated node: ${node.name} (${node.type}) has no connections`);
      }
    });
    
    // Build adjacency graph for path validation
    const adjacencyList = new Map<string, Set<string>>();
    nodes.forEach(node => adjacencyList.set(node.id, new Set()));
    connections.forEach(conn => {
      adjacencyList.get(conn.from)?.add(conn.to);
      adjacencyList.get(conn.to)?.add(conn.from);
    });
    
    // Check OLT-to-ONU paths using BFS
    onus.forEach(onu => {
      let hasPathToOlt = false;
      
      olts.forEach(olt => {
        // BFS to find path from OLT to ONU
        const queue = [olt.id];
        const visited = new Set<string>([olt.id]);
        
        while (queue.length > 0) {
          const current = queue.shift()!;
          
          if (current === onu.id) {
            hasPathToOlt = true;
            break;
          }
          
          const neighbors = adjacencyList.get(current) || new Set();
          neighbors.forEach(neighbor => {
            if (!visited.has(neighbor)) {
              visited.add(neighbor);
              queue.push(neighbor);
            }
          });
        }
        
        if (hasPathToOlt) return;
      });
      
      if (!hasPathToOlt && olts.length > 0) {
        warnings.push(`❌ No valid path from OLT to ONU: ${onu.name}`);
      }
    });
    
    // Validate power budget for each path from OLT to ONU
    const MAX_POWER_BUDGET = 28; // dB - typical PON power budget
    
    olts.forEach(olt => {
      onus.forEach(onu => {
        // Calculate total power loss along the path using DFS
        const visited = new Set<string>();
        const minLoss = { value: Infinity };
        
        const dfs = (currentId: string, targetId: string, currentLoss: number) => {
          if (currentId === targetId) {
            minLoss.value = Math.min(minLoss.value, currentLoss);
            return;
          }
          
          visited.add(currentId);
          
          const currentNode = nodes.find(n => n.id === currentId);
          if (!currentNode) return;
          
          // Add node's insertion loss
          const nodeLoss = currentNode.loss || 0;
          
          connections.forEach(conn => {
            let nextId: string | null = null;
            let connLoss = 0;
            
            if (conn.from === currentId && !visited.has(conn.to)) {
              nextId = conn.to;
              connLoss = conn.powerLoss;
            } else if (conn.to === currentId && !visited.has(conn.from)) {
              nextId = conn.from;
              connLoss = conn.powerLoss;
            }
            
            if (nextId) {
              dfs(nextId, targetId, currentLoss + nodeLoss + connLoss);
            }
          });
          
          visited.delete(currentId);
        };
        
        dfs(olt.id, onu.id, 0);
        
        if (minLoss.value !== Infinity) {
          if (minLoss.value > MAX_POWER_BUDGET) {
            warnings.push(
              `⚡ Power budget exceeded: ${olt.name} → ${onu.name} = ${minLoss.value.toFixed(2)} dB (max: ${MAX_POWER_BUDGET} dB)`
            );
          } else if (minLoss.value > MAX_POWER_BUDGET * 0.85) {
            warnings.push(
              `⚠️ Power budget warning: ${olt.name} → ${onu.name} = ${minLoss.value.toFixed(2)} dB (${((minLoss.value / MAX_POWER_BUDGET) * 100).toFixed(0)}% of max)`
            );
          }
        }
      });
    });
    
    // Check for redundant splitters
    splitters.forEach(splitter => {
      const connCount = connections.filter(
        conn => conn.from === splitter.id || conn.to === splitter.id
      ).length;
      
      if (connCount < 2) {
        warnings.push(`⚠️ Splitter ${splitter.name} has less than 2 connections - may be redundant`);
      }
    });
    
    setValidationWarnings(warnings);
    setShowValidation(true);
    
    if (warnings.length === 0) {
      showNotification('✅ Network validation passed - no issues found', 'success');
    } else {
      showNotification(`⚠️ Found ${warnings.length} validation issue(s)`, 'error');
    }
  }, [nodes, connections, showNotification]);

  const connectNodes = useCallback(() => {
    if (connectionMode === 'manual') {
      showNotification('In manual mode, click nodes directly to connect them', 'info');
      return;
    }
    
    if (nodes.length < 2) {
      showNotification('Add at least 2 nodes to create connections', 'info');
      return;
    }

    // Clear existing connections
    connections.forEach(conn => {
      const layerId = `line-${conn.from}-${conn.to}`;
      if (map.current?.getLayer(layerId)) {
        map.current.removeLayer(layerId);
        map.current.removeSource(layerId);
      }
    });
    setConnections([]);

    if (connectionMode === 'sequential') {
      // Connect nodes sequentially
      for (let i = 0; i < nodes.length - 1; i++) {
        drawConnection(nodes[i].id, nodes[i + 1].id);
      }
      showNotification('Nodes connected sequentially', 'success');
    } else if (connectionMode === 'star') {
      // Find OLT nodes
      const oltNodes = nodes.filter(n => n.type === 'OLT');
      
      if (oltNodes.length === 0) {
        showNotification('Add at least one OLT node for star topology', 'error');
        return;
      }

      // Connect all non-OLT nodes to the first OLT
      const centerOLT = oltNodes[0];
      nodes.forEach(node => {
        if (node.id !== centerOLT.id) {
          drawConnection(centerOLT.id, node.id);
        }
      });
      showNotification(`Star topology created from ${centerOLT.name}`, 'success');
    }
  }, [nodes, connections, connectionMode, drawConnection, showNotification]);

  const totalDistance = connections.reduce((sum, conn) => sum + conn.distance, 0);
  const totalPowerLoss = connections.reduce((sum, conn) => sum + conn.powerLoss, 0);
  const totalCableCost = connections.reduce((sum, conn) => sum + conn.cost, 0);
  const totalEquipmentCost = nodes.reduce((sum, node) => sum + node.price, 0);
  const totalCost = totalCableCost + totalEquipmentCost;

  return (
    <div className="flex flex-col h-[calc(100vh-180px)] gap-4">
      <div className="flex gap-4 flex-wrap">
        <Card className="p-4 flex items-center gap-3">
          <MapPin className="text-primary" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Nodes</div>
            <div className="text-2xl font-bold">{nodes.length}</div>
          </div>
        </Card>
        
        <Card className="p-4 flex items-center gap-3">
          <Ruler className="text-blue-500" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Total Distance</div>
            <div className="text-2xl font-bold">{totalDistance.toFixed(2)} km</div>
          </div>
        </Card>
        
        <Card className="p-4 flex items-center gap-3">
          <Zap className="text-yellow-500" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Power Loss</div>
            <div className="text-2xl font-bold">{totalPowerLoss.toFixed(2)} dB</div>
          </div>
        </Card>
        
        <Card className="p-4 flex items-center gap-3">
          <DollarSign className="text-green-500" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Total Cost</div>
            <div className="text-2xl font-bold">${totalCost.toLocaleString()}</div>
          </div>
        </Card>
      </div>

      <div className="flex gap-2 flex-wrap">
        <select
          value={selectedNodeType}
          onChange={(e) => setSelectedNodeType(e.target.value)}
          className="px-4 py-2 rounded-lg border-2 border-border bg-background"
        >
          <option value="OLT">OLT ($5,000)</option>
          <option value="Splitter">Splitter ($200)</option>
          <option value="ONU">ONU ($150)</option>
        </select>
        
        <Button
          onClick={() => setIsPlacingNode(!isPlacingNode)}
          variant={isPlacingNode ? "default" : "outline"}
        >
          <MapPin size={18} className="mr-2" />
          {isPlacingNode ? 'Click map to place' : 'Add Node'}
        </Button>
        
        <select
          value={selectedCableType}
          onChange={(e) => setSelectedCableType(e.target.value)}
          className="px-4 py-2 rounded-lg border-2 border-border bg-background"
        >
          {Object.values(CABLE_TYPES).map(cable => (
            <option key={cable.id} value={cable.id}>
              {cable.name} ({cable.cores} cores, ${cable.costPerKm}/km)
            </option>
          ))}
        </select>
        
        <select
          value={connectionMode}
          onChange={(e) => setConnectionMode(e.target.value as any)}
          className="px-4 py-2 rounded-lg border-2 border-border bg-background"
        >
          <option value="sequential">Sequential Mode</option>
          <option value="star">Star Topology (from OLT)</option>
          <option value="manual">Manual Selection</option>
        </select>
        
        {connectionMode !== 'manual' && (
          <Button onClick={connectNodes} variant="outline">
            <Zap size={18} className="mr-2" />
            Connect Nodes
          </Button>
        )}
        
        <Button onClick={validateNetwork} variant="outline" className="border-primary">
          <Zap size={18} className="mr-2" />
          Validate Network
        </Button>
        
        <Button
          onClick={() => {
            markers.current.forEach(marker => marker.remove());
            markers.current = [];
            setNodes([]);
            setConnections([]);
            // Remove all line layers
            connections.forEach(conn => {
              const layerId = `line-${conn.from}-${conn.to}`;
              if (map.current?.getLayer(layerId)) {
                map.current.removeLayer(layerId);
                map.current.removeSource(layerId);
              }
            });
            setValidationWarnings([]);
            setShowValidation(false);
            showNotification('Map cleared', 'info');
          }}
          variant="outline"
        >
          Clear Map
        </Button>
      </div>

      <div className="relative flex-1 min-h-[500px]">
        {/* Node Placement Indicator */}
        {isPlacingNode && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none">
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 border-primary animate-pulse">
              <div className="flex items-center gap-2">
                <MapPin className="text-primary" size={24} />
                <span className="font-semibold text-lg">Click on map to place {selectedNodeType}</span>
              </div>
            </Card>
          </div>
        )}
        
        {/* Manual Connection Mode Indicator */}
        {connectionMode === 'manual' && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <Card className="p-3 backdrop-blur-sm bg-background/95 shadow-lg border-2 border-primary">
              <span className="font-semibold">
                {selectedNodesForConnection.length === 0 
                  ? '🔵 Manual Mode: Click nodes to connect them' 
                  : selectedNodesForConnection.length === 1
                  ? '🔵 Select second node to connect'
                  : 'Connecting nodes...'}
              </span>
            </Card>
          </div>
        )}
        
        {/* Validation Warnings Panel */}
        {showValidation && validationWarnings.length > 0 && (
          <div className="absolute top-4 right-4 z-10 max-w-md pointer-events-auto">
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 border-destructive">
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-bold text-lg">Network Validation Issues</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowValidation(false)}
                  className="h-6 w-6 p-0"
                >
                  <X size={16} />
                </Button>
              </div>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {validationWarnings.map((warning, index) => (
                  <div 
                    key={index} 
                    className="p-2 rounded bg-destructive/10 text-sm border border-destructive/20"
                  >
                    {warning}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
        
        {/* Validation Success Panel */}
        {showValidation && validationWarnings.length === 0 && (
          <div className="absolute top-4 right-4 z-10 max-w-md pointer-events-auto">
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 border-primary">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-lg text-primary">✅ Network Valid</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    All connections are properly configured with valid power budgets.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowValidation(false)}
                  className="h-6 w-6 p-0"
                >
                  <X size={16} />
                </Button>
              </div>
            </Card>
          </div>
        )}
        
        {/* Node Edit Popup */}
        {editingNode && nodePopupPosition && (
          <div 
            className="absolute z-20 pointer-events-auto"
            style={{
              left: `${nodePopupPosition.x}px`,
              top: `${nodePopupPosition.y}px`,
              transform: 'translate(-50%, -100%)',
              marginTop: '-10px'
            }}
          >
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 border-primary min-w-[280px]">
              <div className="flex justify-between items-start mb-3">
                <h3 className="font-bold text-lg">Edit Node</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 -mt-1 -mr-1"
                  onClick={() => {
                    setEditingNode(null);
                    setNodePopupPosition(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              
              <div className="space-y-3">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Name:</span>
                    <span className="font-semibold">{editingNode.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Current Type:</span>
                    <span className="font-semibold">{editingNode.type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Price:</span>
                    <span className="font-semibold text-green-600">${editingNode.price.toLocaleString()}</span>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Change Type:</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border-2 border-border bg-background"
                    onChange={(e) => updateNodeType(editingNode.id, e.target.value)}
                    defaultValue={editingNode.type}
                  >
                    <option value="OLT">OLT ($5,000)</option>
                    <option value="Splitter">Splitter ($200)</option>
                    <option value="ONU">ONU ($150)</option>
                  </select>
                </div>
                
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => deleteNode(editingNode.id)}
                >
                  <X className="h-4 w-4 mr-2" />
                  Delete Node
                </Button>
              </div>
            </Card>
          </div>
        )}
        
        {/* Connection Details Popup */}
        {selectedConnection && connectionPopupPosition && (
          <div 
            className="absolute z-20 pointer-events-auto"
            style={{
              left: `${connectionPopupPosition.x}px`,
              top: `${connectionPopupPosition.y}px`,
              transform: 'translate(-50%, -100%)',
              marginTop: '-10px'
            }}
          >
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 border-primary min-w-[280px]">
              <div className="flex justify-between items-start mb-3">
                <h3 className="font-bold text-lg">Connection Details</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 -mt-1 -mr-1"
                  onClick={() => {
                    setSelectedConnection(null);
                    setConnectionPopupPosition(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              
              <div className="space-y-2 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Cable Type:</span>
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-4 h-4 rounded-full" 
                      style={{ backgroundColor: selectedConnection.cableType.color }}
                    />
                    <span className="font-semibold">{selectedConnection.cableType.name}</span>
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cores:</span>
                  <span className="font-semibold">{selectedConnection.cableType.cores}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Distance:</span>
                  <span className="font-semibold">{selectedConnection.distance.toFixed(3)} km ({(selectedConnection.distance * 1000).toFixed(0)}m)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Loss/km:</span>
                  <span className="font-semibold">{selectedConnection.cableType.lossPerKm} dB/km</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Power Loss:</span>
                  <span className="font-semibold text-yellow-600">{selectedConnection.powerLoss.toFixed(3)} dB</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cable Cost:</span>
                  <span className="font-semibold text-green-600">${selectedConnection.cost.toFixed(2)}</span>
                </div>
              </div>
              
              <Button
                variant="destructive"
                size="sm"
                className="w-full mt-4"
                onClick={() => deleteConnection(selectedConnection)}
              >
                <X className="h-4 w-4 mr-2" />
                Delete Connection
              </Button>
            </Card>
          </div>
        )}
        
        {/* Search Overlay */}
        <div className="absolute top-4 left-4 z-10 w-80">
          <Card className="p-3 backdrop-blur-sm bg-background/95 shadow-lg">
            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="Search for address or location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && searchLocation()}
                className="flex-1"
              />
              <Button
                onClick={searchLocation}
                disabled={isSearching}
                size="icon"
              >
                <Search className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        </div>
        
        <div ref={mapContainer} className="w-full h-full rounded-lg shadow-lg" />
      </div>

      {connections.length > 0 && (
        <Card className="p-4">
          <h3 className="font-bold mb-2">Connection Details</h3>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {connections.map((conn, idx) => (
              <div key={idx} className="text-sm border-b border-border pb-2">
                <div className="flex items-center gap-2 mb-1">
                  <div 
                    className="w-3 h-3 rounded-full" 
                    style={{ backgroundColor: conn.cableType.color }}
                  />
                  <span className="font-semibold">Connection {idx + 1} - {conn.cableType.name}</span>
                </div>
                <div className="text-muted-foreground">
                  Distance: {conn.distance.toFixed(3)} km ({(conn.distance * 1000).toFixed(0)}m) | 
                  Loss: {conn.powerLoss.toFixed(3)} dB | 
                  Cable Cost: ${conn.cost.toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

export default GISMapping;
