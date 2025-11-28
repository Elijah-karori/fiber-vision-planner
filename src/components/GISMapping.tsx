import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapPin, Ruler, DollarSign, Zap, Search, X, Layers, Eye, EyeOff, Cable, Router, Server, Radio, Wifi, Settings } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';
import { Badge } from './ui/badge';

interface GISMappingProps {
  showNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PortInfo {
  portNumber: number;
  connectedTo: string | null;
  portType: 'input' | 'output' | 'bidirectional';
}

interface NetworkNode {
  id: string;
  type: string;
  name: string;
  lat: number;
  lng: number;
  loss: number;
  price: number;
  ports: PortInfo[];
  maxPorts: number;
  coverageRadius: number; // in km
}

interface CableType {
  id: string;
  name: string;
  cores: number;
  lossPerKm: number;
  costPerKm: number;
  color: string;
  compatibleWith: string[];
  lineStyle: 'solid' | 'dashed' | 'dotted';
  bandwidth: string;
}

interface NetworkConnection {
  id: string;
  from: string;
  to: string;
  fromPort: number;
  toPort: number;
  distance: number;
  powerLoss: number;
  cost: number;
  cableType: CableType;
}

type MapStyle = 'street' | 'satellite' | 'terrain' | 'dark';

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
  const [mapStyle, setMapStyle] = useState<MapStyle>('street');
  const [showCoverageCircles, setShowCoverageCircles] = useState(true);
  const [showConnectionLabels, setShowConnectionLabels] = useState(true);
  const [showPortInfo, setShowPortInfo] = useState(true);
  const markers = useRef<maplibregl.Marker[]>([]);
  const searchMarker = useRef<maplibregl.Marker | null>(null);
  const coverageCircles = useRef<string[]>([]);
  const connectionLabels = useRef<maplibregl.Marker[]>([]);

  const MAP_STYLES: Record<MapStyle, { name: string; tiles: string }> = {
    street: {
      name: 'Street View',
      tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    },
    satellite: {
      name: 'Satellite',
      tiles: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    },
    terrain: {
      name: 'Terrain',
      tiles: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
    },
    dark: {
      name: 'Dark Mode',
      tiles: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png',
    },
  };

  const CABLE_TYPES: Record<string, CableType> = {
    'adss-12': {
      id: 'adss-12',
      name: 'ADSS 12-Core',
      cores: 12,
      lossPerKm: 0.22,
      costPerKm: 1200,
      color: '#3b82f6',
      compatibleWith: ['OLT', 'Splitter', 'ONU', 'Router', 'Switch'],
      lineStyle: 'solid',
      bandwidth: '10 Gbps',
    },
    'adss-24': {
      id: 'adss-24',
      name: 'ADSS 24-Core',
      cores: 24,
      lossPerKm: 0.25,
      costPerKm: 1500,
      color: '#10b981',
      compatibleWith: ['OLT', 'Splitter', 'Router', 'Switch'],
      lineStyle: 'solid',
      bandwidth: '40 Gbps',
    },
    'adss-48': {
      id: 'adss-48',
      name: 'ADSS 48-Core',
      cores: 48,
      lossPerKm: 0.28,
      costPerKm: 2000,
      color: '#f59e0b',
      compatibleWith: ['OLT', 'Splitter', 'Router'],
      lineStyle: 'solid',
      bandwidth: '100 Gbps',
    },
    'outdoor-fiber': {
      id: 'outdoor-fiber',
      name: 'Outdoor Fiber',
      cores: 6,
      lossPerKm: 0.3,
      costPerKm: 800,
      color: '#8b5cf6',
      compatibleWith: ['Splitter', 'ONU', 'FAT', 'Router'],
      lineStyle: 'solid',
      bandwidth: '1 Gbps',
    },
    'indoor-fiber': {
      id: 'indoor-fiber',
      name: 'Indoor Fiber',
      cores: 4,
      lossPerKm: 0.35,
      costPerKm: 500,
      color: '#ec4899',
      compatibleWith: ['ONU', 'FAT'],
      lineStyle: 'dashed',
      bandwidth: '1 Gbps',
    },
    'drop-cable': {
      id: 'drop-cable',
      name: 'Drop Cable',
      cores: 2,
      lossPerKm: 0.4,
      costPerKm: 300,
      color: '#06b6d4',
      compatibleWith: ['FAT', 'ONU'],
      lineStyle: 'dashed',
      bandwidth: '1 Gbps',
    },
    'ethernet-cat6': {
      id: 'ethernet-cat6',
      name: 'Ethernet CAT6',
      cores: 8,
      lossPerKm: 0.5,
      costPerKm: 150,
      color: '#64748b',
      compatibleWith: ['Router', 'Switch', 'ONU'],
      lineStyle: 'dotted',
      bandwidth: '10 Gbps',
    },
  };

  const EQUIPMENT_CONFIG: Record<string, { 
    price: number; 
    icon: string; 
    color: string; 
    maxPorts: number; 
    loss: number;
    coverageRadius: number;
    description: string;
  }> = {
    OLT: { 
      price: 5000, 
      icon: 'S', 
      color: '#3b82f6', 
      maxPorts: 16, 
      loss: 0,
      coverageRadius: 20,
      description: 'Optical Line Terminal - Network Source',
    },
    Splitter: { 
      price: 200, 
      icon: 'SP', 
      color: '#10b981', 
      maxPorts: 8, 
      loss: 3.5,
      coverageRadius: 5,
      description: '1:8 Passive Optical Splitter',
    },
    ONU: { 
      price: 150, 
      icon: 'U', 
      color: '#f59e0b', 
      maxPorts: 4, 
      loss: 0,
      coverageRadius: 0.1,
      description: 'Optical Network Unit - End Device',
    },
    Router: { 
      price: 800, 
      icon: 'R', 
      color: '#ef4444', 
      maxPorts: 8, 
      loss: 0,
      coverageRadius: 0.5,
      description: 'Network Router - Traffic Management',
    },
    Switch: { 
      price: 400, 
      icon: 'SW', 
      color: '#a855f7', 
      maxPorts: 24, 
      loss: 0,
      coverageRadius: 0.1,
      description: 'Network Switch - Layer 2 Device',
    },
    FAT: { 
      price: 100, 
      icon: 'F', 
      color: '#14b8a6', 
      maxPorts: 16, 
      loss: 0.5,
      coverageRadius: 0.2,
      description: 'Fiber Access Terminal - Distribution Box',
    },
    Amplifier: { 
      price: 1500, 
      icon: 'A', 
      color: '#f97316', 
      maxPorts: 2, 
      loss: -15, // Negative loss = gain
      coverageRadius: 0,
      description: 'Optical Amplifier - Signal Boost',
    },
  };

  const changeMapStyle = useCallback((style: MapStyle) => {
    if (!map.current) return;
    
    setMapStyle(style);
    const styleConfig = MAP_STYLES[style];
    
    // Update the source tiles
    const source = map.current.getSource('osm') as maplibregl.RasterTileSource;
    if (source) {
      // Remove and re-add with new tiles
      map.current.removeLayer('osm');
      map.current.removeSource('osm');
      
      map.current.addSource('osm', {
        type: 'raster',
        tiles: [styleConfig.tiles],
        tileSize: 256,
      });
      
      map.current.addLayer({
        id: 'osm',
        type: 'raster',
        source: 'osm',
      }, map.current.getStyle().layers[1]?.id); // Add before other layers
    }
    
    showNotification(`Map style changed to ${styleConfig.name}`, 'info');
  }, [showNotification]);

  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: [MAP_STYLES[mapStyle].tiles],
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
      center: [-0.1276, 51.5074],
      zoom: 13,
    });

    map.current.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.current.addControl(new maplibregl.ScaleControl({ maxWidth: 200 }), 'bottom-left');

    return () => {
      markers.current.forEach(marker => marker.remove());
      connectionLabels.current.forEach(label => label.remove());
      searchMarker.current?.remove();
      map.current?.remove();
    };
  }, []);

  const createEquipmentIcon = (type: string, name: string, isSelected: boolean = false): HTMLDivElement => {
    const config = EQUIPMENT_CONFIG[type];
    const el = document.createElement('div');
    el.className = 'equipment-marker';
    
    // Create Cisco Packet Tracer style icon
    el.innerHTML = `
      <div style="
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        cursor: pointer;
      ">
        <div style="
          width: 48px;
          height: 48px;
          border-radius: ${type === 'Router' ? '50%' : type === 'Switch' ? '4px' : '8px'};
          background: linear-gradient(135deg, ${config.color}, ${config.color}dd);
          border: 3px solid ${isSelected ? '#fbbf24' : 'white'};
          box-shadow: 0 4px 12px rgba(0,0,0,0.3)${isSelected ? ', 0 0 0 4px rgba(251,191,36,0.4)' : ''};
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-weight: bold;
          font-size: 14px;
          font-family: 'Courier New', monospace;
          transition: all 0.2s ease;
        ">${config.icon}</div>
        <div style="
          margin-top: 4px;
          padding: 2px 6px;
          background: rgba(0,0,0,0.8);
          border-radius: 4px;
          color: white;
          font-size: 10px;
          font-weight: 600;
          white-space: nowrap;
          max-width: 80px;
          overflow: hidden;
          text-overflow: ellipsis;
        ">${name}</div>
        <div style="
          position: absolute;
          top: -8px;
          right: -8px;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: ${config.maxPorts > 8 ? '#22c55e' : config.maxPorts > 4 ? '#f59e0b' : '#ef4444'};
          border: 2px solid white;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-size: 9px;
          font-weight: bold;
        ">${config.maxPorts}</div>
      </div>
    `;
    
    return el;
  };

  const drawCoverageCircle = useCallback((node: NetworkNode) => {
    if (!map.current || node.coverageRadius <= 0 || !showCoverageCircles) return;
    
    const circleId = `coverage-${node.id}`;
    
    // Remove existing circle if any
    if (map.current.getLayer(circleId)) {
      map.current.removeLayer(circleId);
      map.current.removeSource(circleId);
    }
    
    // Create circle using a polygon approximation
    const config = EQUIPMENT_CONFIG[node.type];
    const center = [node.lng, node.lat];
    const radiusInKm = node.coverageRadius;
    const points = 64;
    const coordinates: number[][] = [];
    
    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * 2 * Math.PI;
      const dx = radiusInKm / 111.32 * Math.cos(angle);
      const dy = radiusInKm / (111.32 * Math.cos(node.lat * Math.PI / 180)) * Math.sin(angle);
      coordinates.push([center[0] + dy, center[1] + dx]);
    }
    
    map.current.addSource(circleId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [coordinates],
        },
      },
    });
    
    map.current.addLayer({
      id: circleId,
      type: 'fill',
      source: circleId,
      paint: {
        'fill-color': config.color,
        'fill-opacity': 0.1,
      },
    });
    
    // Add border
    map.current.addLayer({
      id: `${circleId}-border`,
      type: 'line',
      source: circleId,
      paint: {
        'line-color': config.color,
        'line-width': 2,
        'line-dasharray': [4, 4],
        'line-opacity': 0.5,
      },
    });
    
    coverageCircles.current.push(circleId);
  }, [showCoverageCircles]);

  const removeCoverageCircle = useCallback((nodeId: string) => {
    if (!map.current) return;
    
    const circleId = `coverage-${nodeId}`;
    if (map.current.getLayer(circleId)) {
      map.current.removeLayer(circleId);
      map.current.removeLayer(`${circleId}-border`);
      map.current.removeSource(circleId);
    }
    
    coverageCircles.current = coverageCircles.current.filter(id => id !== circleId);
  }, []);

  const getNextAvailablePort = (node: NetworkNode): number => {
    const usedPorts = node.ports.filter(p => p.connectedTo !== null).map(p => p.portNumber);
    for (let i = 1; i <= node.maxPorts; i++) {
      if (!usedPorts.includes(i)) return i;
    }
    return -1; // No available ports
  };

  const addNode = useCallback((lat: number, lng: number) => {
    const nodeId = `node-${Date.now()}`;
    const config = EQUIPMENT_CONFIG[selectedNodeType];
    
    const ports: PortInfo[] = Array.from({ length: config.maxPorts }, (_, i) => ({
      portNumber: i + 1,
      connectedTo: null,
      portType: 'bidirectional' as const,
    }));
    
    const newNode: NetworkNode = {
      id: nodeId,
      type: selectedNodeType,
      name: `${selectedNodeType}-${nodes.length + 1}`,
      lat,
      lng,
      loss: config.loss,
      price: config.price,
      ports,
      maxPorts: config.maxPorts,
      coverageRadius: config.coverageRadius,
    };

    const el = createEquipmentIcon(selectedNodeType, newNode.name);
    
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (connectionMode === 'manual') {
        selectNodeForConnection(nodeId);
      } else {
        const rect = mapContainer.current?.getBoundingClientRect();
        if (rect) {
          setNodePopupPosition({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
        }
        setEditingNode(newNode);
      }
    });

    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([lng, lat])
      .addTo(map.current!);

    markers.current.push(marker);
    setNodes(prev => [...prev, newNode]);
    setIsPlacingNode(false);
    
    // Draw coverage circle
    setTimeout(() => drawCoverageCircle(newNode), 100);
    
    showNotification(`${selectedNodeType} placed with ${config.maxPorts} ports`, 'success');
  }, [selectedNodeType, nodes.length, connectionMode, drawCoverageCircle]);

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
        
        if (searchMarker.current) {
          searchMarker.current.remove();
        }
        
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
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const createConnectionLabel = useCallback((conn: NetworkConnection, from: NetworkNode, to: NetworkNode) => {
    if (!showConnectionLabels || !map.current) return;
    
    const midLat = (from.lat + to.lat) / 2;
    const midLng = (from.lng + to.lng) / 2;
    
    const el = document.createElement('div');
    el.className = 'connection-label';
    el.innerHTML = `
      <div style="
        background: rgba(0,0,0,0.85);
        color: white;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 10px;
        font-family: monospace;
        white-space: nowrap;
        border: 1px solid ${conn.cableType.color};
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      ">
        <div style="color: ${conn.cableType.color}; font-weight: bold;">${conn.cableType.name}</div>
        <div>📏 ${conn.distance >= 1 ? conn.distance.toFixed(2) + ' km' : (conn.distance * 1000).toFixed(0) + ' m'}</div>
        <div>⚡ -${conn.powerLoss.toFixed(2)} dB</div>
        <div>🔌 P${conn.fromPort} → P${conn.toPort}</div>
      </div>
    `;
    
    const label = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([midLng, midLat])
      .addTo(map.current);
    
    connectionLabels.current.push(label);
  }, [showConnectionLabels]);

  const drawConnection = useCallback((fromId: string, toId: string) => {
    const from = nodes.find(n => n.id === fromId);
    const to = nodes.find(n => n.id === toId);
    
    if (!from || !to || !map.current) return;

    const connectionId = `conn-${Date.now()}`;
    const lineId = `line-${fromId}-${toId}`;
    
    if (map.current.getSource(lineId)) return;

    const cableType = CABLE_TYPES[selectedCableType];
    
    if (!cableType.compatibleWith.includes(from.type) || !cableType.compatibleWith.includes(to.type)) {
      showNotification(`${cableType.name} is not compatible with ${from.type} or ${to.type}`, 'error');
      return;
    }

    // Check port availability
    const fromPort = getNextAvailablePort(from);
    const toPort = getNextAvailablePort(to);
    
    if (fromPort === -1) {
      showNotification(`No available ports on ${from.name}`, 'error');
      return;
    }
    if (toPort === -1) {
      showNotification(`No available ports on ${to.name}`, 'error');
      return;
    }

    const distance = calculateDistance(from.lat, from.lng, to.lat, to.lng);
    const powerLoss = distance * cableType.lossPerKm;
    const cost = distance * cableType.costPerKm;

    const connection: NetworkConnection = {
      id: connectionId,
      from: fromId,
      to: toId,
      fromPort,
      toPort,
      distance,
      powerLoss,
      cost,
      cableType,
    };

    // Update port connections
    setNodes(prev => prev.map(n => {
      if (n.id === fromId) {
        const newPorts = [...n.ports];
        const portIndex = newPorts.findIndex(p => p.portNumber === fromPort);
        if (portIndex !== -1) {
          newPorts[portIndex] = { ...newPorts[portIndex], connectedTo: toId };
        }
        return { ...n, ports: newPorts };
      }
      if (n.id === toId) {
        const newPorts = [...n.ports];
        const portIndex = newPorts.findIndex(p => p.portNumber === toPort);
        if (portIndex !== -1) {
          newPorts[portIndex] = { ...newPorts[portIndex], connectedTo: fromId };
        }
        return { ...n, ports: newPorts };
      }
      return n;
    }));

    setConnections(prev => [...prev, connection]);

    // Draw line with style based on cable type
    const lineDashArray = cableType.lineStyle === 'dashed' 
      ? [8, 4] 
      : cableType.lineStyle === 'dotted' 
        ? [2, 4] 
        : [];

    map.current.addSource(lineId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: { from: fromId, to: toId },
        geometry: {
          type: 'LineString',
          coordinates: [[from.lng, from.lat], [to.lng, to.lat]],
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
        'line-width': 4,
        'line-dasharray': lineDashArray.length > 0 ? lineDashArray : undefined,
      },
    });

    // Add glow effect layer
    map.current.addLayer({
      id: `${lineId}-glow`,
      type: 'line',
      source: lineId,
      layout: {
        'line-join': 'round',
        'line-cap': 'round',
      },
      paint: {
        'line-color': cableType.color,
        'line-width': 8,
        'line-opacity': 0.3,
        'line-blur': 4,
      },
    }, lineId);

    // Create connection label
    createConnectionLabel(connection, from, to);

    map.current.on('click', lineId, (e) => {
      const rect = mapContainer.current?.getBoundingClientRect();
      if (rect) {
        setConnectionPopupPosition({
          x: e.originalEvent.clientX - rect.left,
          y: e.originalEvent.clientY - rect.top,
        });
      }
      setSelectedConnection(connection);
    });

    map.current.on('mouseenter', lineId, () => {
      if (map.current) {
        map.current.getCanvas().style.cursor = 'pointer';
        map.current.setPaintProperty(lineId, 'line-width', 6);
      }
    });

    map.current.on('mouseleave', lineId, () => {
      if (map.current) {
        map.current.getCanvas().style.cursor = '';
        map.current.setPaintProperty(lineId, 'line-width', 4);
      }
    });
  }, [nodes, selectedCableType, createConnectionLabel, showNotification]);

  const connectTwoNodes = useCallback((fromId: string, toId: string) => {
    drawConnection(fromId, toId);
    showNotification('Nodes connected', 'success');
  }, [drawConnection, showNotification]);

  const selectNodeForConnection = useCallback((nodeId: string) => {
    if (connectionMode !== 'manual') return;
    
    setSelectedNodesForConnection(prev => {
      if (prev.includes(nodeId)) {
        return prev.filter(id => id !== nodeId);
      } else if (prev.length < 2) {
        const newSelection = [...prev, nodeId];
        if (newSelection.length === 2) {
          connectTwoNodes(newSelection[0], newSelection[1]);
          return [];
        }
        return newSelection;
      }
      return prev;
    });
  }, [connectionMode, connectTwoNodes]);

  const deleteNode = useCallback((nodeId: string) => {
    // Remove coverage circle
    removeCoverageCircle(nodeId);
    
    // Remove connections
    const nodeConnections = connections.filter(c => c.from === nodeId || c.to === nodeId);
    nodeConnections.forEach(conn => {
      const layerId = `line-${conn.from}-${conn.to}`;
      if (map.current?.getLayer(layerId)) {
        map.current.removeLayer(`${layerId}-glow`);
        map.current.removeLayer(layerId);
        map.current.removeSource(layerId);
      }
    });
    
    const markerIndex = markers.current.findIndex(m => {
      const lngLat = m.getLngLat();
      const node = nodes.find(n => n.id === nodeId);
      return node && lngLat.lat === node.lat && lngLat.lng === node.lng;
    });
    
    if (markerIndex !== -1) {
      markers.current[markerIndex].remove();
      markers.current.splice(markerIndex, 1);
    }
    
    setNodes(prev => prev.filter(n => n.id !== nodeId));
    setConnections(prev => prev.filter(c => c.from !== nodeId && c.to !== nodeId));
    setEditingNode(null);
    setNodePopupPosition(null);
    showNotification('Node deleted', 'info');
  }, [nodes, connections, removeCoverageCircle, showNotification]);

  const updateNodeType = useCallback((nodeId: string, newType: string) => {
    const config = EQUIPMENT_CONFIG[newType];
    
    setNodes(prev => prev.map(n => {
      if (n.id === nodeId) {
        const ports: PortInfo[] = Array.from({ length: config.maxPorts }, (_, i) => ({
          portNumber: i + 1,
          connectedTo: n.ports[i]?.connectedTo || null,
          portType: 'bidirectional' as const,
        }));
        
        return { 
          ...n, 
          type: newType, 
          name: `${newType}-${nodes.findIndex(node => node.id === nodeId) + 1}`, 
          price: config.price,
          loss: config.loss,
          maxPorts: config.maxPorts,
          ports,
          coverageRadius: config.coverageRadius,
        };
      }
      return n;
    }));
    
    // Update marker
    const node = nodes.find(n => n.id === nodeId);
    const markerIndex = markers.current.findIndex(m => {
      const lngLat = m.getLngLat();
      return node && lngLat.lat === node.lat && lngLat.lng === node.lng;
    });
    
    if (markerIndex !== -1 && node) {
      const oldMarker = markers.current[markerIndex];
      const lngLat = oldMarker.getLngLat();
      oldMarker.remove();
      
      const newName = `${newType}-${nodes.findIndex(n => n.id === nodeId) + 1}`;
      const el = createEquipmentIcon(newType, newName);
      
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (connectionMode === 'manual') {
          selectNodeForConnection(nodeId);
        } else {
          const rect = mapContainer.current?.getBoundingClientRect();
          if (rect) {
            setNodePopupPosition({
              x: e.clientX - rect.left,
              y: e.clientY - rect.top,
            });
          }
          setEditingNode({
            ...node,
            type: newType,
            name: newName,
            price: config.price,
            maxPorts: config.maxPorts,
            coverageRadius: config.coverageRadius,
          });
        }
      });
      
      const newMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(lngLat)
        .addTo(map.current!);
      
      markers.current[markerIndex] = newMarker;
      
      // Update coverage circle
      removeCoverageCircle(nodeId);
      if (config.coverageRadius > 0) {
        drawCoverageCircle({
          ...node,
          type: newType,
          coverageRadius: config.coverageRadius,
        });
      }
    }
    
    setEditingNode(null);
    setNodePopupPosition(null);
    showNotification(`Node updated to ${newType}`, 'success');
  }, [nodes, connectionMode, selectNodeForConnection, removeCoverageCircle, drawCoverageCircle, showNotification]);

  const deleteConnection = useCallback((conn: NetworkConnection) => {
    const layerId = `line-${conn.from}-${conn.to}`;
    if (map.current?.getLayer(layerId)) {
      map.current.removeLayer(`${layerId}-glow`);
      map.current.removeLayer(layerId);
      map.current.removeSource(layerId);
    }
    
    // Clear port connections
    setNodes(prev => prev.map(n => {
      if (n.id === conn.from) {
        const newPorts = n.ports.map(p => 
          p.portNumber === conn.fromPort ? { ...p, connectedTo: null } : p
        );
        return { ...n, ports: newPorts };
      }
      if (n.id === conn.to) {
        const newPorts = n.ports.map(p => 
          p.portNumber === conn.toPort ? { ...p, connectedTo: null } : p
        );
        return { ...n, ports: newPorts };
      }
      return n;
    }));
    
    setConnections(prev => prev.filter(c => c.id !== conn.id));
    setSelectedConnection(null);
    setConnectionPopupPosition(null);
    showNotification('Connection deleted', 'info');
  }, [showNotification]);

  const validateNetwork = useCallback(() => {
    const warnings: string[] = [];
    
    const olts = nodes.filter(n => n.type === 'OLT');
    const onus = nodes.filter(n => n.type === 'ONU');
    const splitters = nodes.filter(n => n.type === 'Splitter');
    
    if (olts.length === 0 && nodes.length > 0) {
      warnings.push('⚠️ No OLT found - network requires at least one OLT as power source');
    }
    
    nodes.forEach(node => {
      const hasConnection = connections.some(
        conn => conn.from === node.id || conn.to === node.id
      );
      if (!hasConnection && nodes.length > 1) {
        warnings.push(`🔴 Isolated node: ${node.name} (${node.type}) has no connections`);
      }
      
      // Check port utilization
      const usedPorts = node.ports.filter(p => p.connectedTo !== null).length;
      if (usedPorts === node.maxPorts && node.type !== 'ONU') {
        warnings.push(`⚠️ ${node.name} has all ${node.maxPorts} ports used - no capacity for expansion`);
      }
    });
    
    const adjacencyList = new Map<string, Set<string>>();
    nodes.forEach(node => adjacencyList.set(node.id, new Set()));
    connections.forEach(conn => {
      adjacencyList.get(conn.from)?.add(conn.to);
      adjacencyList.get(conn.to)?.add(conn.from);
    });
    
    onus.forEach(onu => {
      let hasPathToOlt = false;
      
      olts.forEach(olt => {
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
    
    const MAX_POWER_BUDGET = 28;
    
    olts.forEach(olt => {
      onus.forEach(onu => {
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
        map.current.removeLayer(`${layerId}-glow`);
        map.current.removeLayer(layerId);
        map.current.removeSource(layerId);
      }
    });
    connectionLabels.current.forEach(label => label.remove());
    connectionLabels.current = [];
    setConnections([]);

    if (connectionMode === 'sequential') {
      for (let i = 0; i < nodes.length - 1; i++) {
        drawConnection(nodes[i].id, nodes[i + 1].id);
      }
      showNotification('Nodes connected sequentially', 'success');
    } else if (connectionMode === 'star') {
      const oltNodes = nodes.filter(n => n.type === 'OLT');
      
      if (oltNodes.length === 0) {
        showNotification('Add at least one OLT node for star topology', 'error');
        return;
      }

      const centerOLT = oltNodes[0];
      nodes.forEach(node => {
        if (node.id !== centerOLT.id) {
          drawConnection(centerOLT.id, node.id);
        }
      });
      showNotification(`Star topology created from ${centerOLT.name}`, 'success');
    }
  }, [nodes, connections, connectionMode, drawConnection, showNotification]);

  const toggleCoverageCircles = useCallback(() => {
    setShowCoverageCircles(prev => {
      const newValue = !prev;
      if (newValue) {
        nodes.forEach(node => drawCoverageCircle(node));
      } else {
        coverageCircles.current.forEach(circleId => {
          if (map.current?.getLayer(circleId)) {
            map.current.removeLayer(circleId);
            map.current.removeLayer(`${circleId}-border`);
            map.current.removeSource(circleId);
          }
        });
        coverageCircles.current = [];
      }
      return newValue;
    });
  }, [nodes, drawCoverageCircle]);

  const toggleConnectionLabels = useCallback(() => {
    setShowConnectionLabels(prev => {
      const newValue = !prev;
      if (!newValue) {
        connectionLabels.current.forEach(label => label.remove());
        connectionLabels.current = [];
      } else {
        // Re-create labels
        connections.forEach(conn => {
          const from = nodes.find(n => n.id === conn.from);
          const to = nodes.find(n => n.id === conn.to);
          if (from && to) {
            createConnectionLabel(conn, from, to);
          }
        });
      }
      return newValue;
    });
  }, [connections, nodes, createConnectionLabel]);

  const totalDistance = connections.reduce((sum, conn) => sum + conn.distance, 0);
  const totalPowerLoss = connections.reduce((sum, conn) => sum + conn.powerLoss, 0);
  const totalCableCost = connections.reduce((sum, conn) => sum + conn.cost, 0);
  const totalEquipmentCost = nodes.reduce((sum, node) => sum + node.price, 0);
  const totalCost = totalCableCost + totalEquipmentCost;

  return (
    <div className="flex flex-col h-[calc(100vh-180px)] gap-4">
      {/* Stats Cards */}
      <div className="flex gap-4 flex-wrap">
        <Card className="p-4 flex items-center gap-3">
          <Server className="text-primary" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Equipment</div>
            <div className="text-2xl font-bold">{nodes.length}</div>
          </div>
        </Card>
        
        <Card className="p-4 flex items-center gap-3">
          <Ruler className="text-blue-500" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Total Distance</div>
            <div className="text-2xl font-bold">
              {totalDistance >= 1 ? `${totalDistance.toFixed(2)} km` : `${(totalDistance * 1000).toFixed(0)} m`}
            </div>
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
        
        <Card className="p-4 flex items-center gap-3">
          <Cable className="text-purple-500" size={24} />
          <div>
            <div className="text-sm text-muted-foreground">Connections</div>
            <div className="text-2xl font-bold">{connections.length}</div>
          </div>
        </Card>
      </div>

      {/* Controls Row 1 - Equipment & Placement */}
      <div className="flex gap-2 flex-wrap items-center">
        <select
          value={selectedNodeType}
          onChange={(e) => setSelectedNodeType(e.target.value)}
          className="px-4 py-2 rounded-lg border-2 border-border bg-background text-sm"
        >
          {Object.entries(EQUIPMENT_CONFIG).map(([type, config]) => (
            <option key={type} value={type}>
              {type} (${config.price.toLocaleString()}) - {config.maxPorts} ports
            </option>
          ))}
        </select>
        
        <Button
          onClick={() => setIsPlacingNode(!isPlacingNode)}
          variant={isPlacingNode ? "default" : "outline"}
        >
          <MapPin size={18} className="mr-2" />
          {isPlacingNode ? 'Click map to place' : 'Add Equipment'}
        </Button>
        
        <div className="h-6 w-px bg-border mx-2" />
        
        <select
          value={selectedCableType}
          onChange={(e) => setSelectedCableType(e.target.value)}
          className="px-4 py-2 rounded-lg border-2 border-border bg-background text-sm"
        >
          {Object.values(CABLE_TYPES).map(cable => (
            <option key={cable.id} value={cable.id}>
              {cable.name} ({cable.cores} cores, {cable.bandwidth})
            </option>
          ))}
        </select>
        
        <select
          value={connectionMode}
          onChange={(e) => setConnectionMode(e.target.value as 'sequential' | 'star' | 'manual')}
          className="px-4 py-2 rounded-lg border-2 border-border bg-background text-sm"
        >
          <option value="sequential">Sequential Mode</option>
          <option value="star">Star Topology</option>
          <option value="manual">Manual Selection</option>
        </select>
        
        {connectionMode !== 'manual' && (
          <Button onClick={connectNodes} variant="outline">
            <Zap size={18} className="mr-2" />
            Connect Nodes
          </Button>
        )}
      </div>

      {/* Controls Row 2 - Map & View Options */}
      <div className="flex gap-2 flex-wrap items-center">
        <div className="flex items-center gap-2 bg-muted rounded-lg p-1">
          <Layers size={16} className="ml-2 text-muted-foreground" />
          {Object.entries(MAP_STYLES).map(([key, style]) => (
            <Button
              key={key}
              size="sm"
              variant={mapStyle === key ? "default" : "ghost"}
              onClick={() => changeMapStyle(key as MapStyle)}
              className="text-xs"
            >
              {style.name}
            </Button>
          ))}
        </div>
        
        <div className="h-6 w-px bg-border mx-2" />
        
        <Button
          size="sm"
          variant={showCoverageCircles ? "default" : "outline"}
          onClick={toggleCoverageCircles}
        >
          {showCoverageCircles ? <Eye size={16} className="mr-1" /> : <EyeOff size={16} className="mr-1" />}
          Coverage
        </Button>
        
        <Button
          size="sm"
          variant={showConnectionLabels ? "default" : "outline"}
          onClick={toggleConnectionLabels}
        >
          {showConnectionLabels ? <Eye size={16} className="mr-1" /> : <EyeOff size={16} className="mr-1" />}
          Labels
        </Button>
        
        <Button onClick={validateNetwork} variant="outline" size="sm">
          <Settings size={16} className="mr-1" />
          Validate
        </Button>
        
        <Button
          onClick={() => {
            markers.current.forEach(marker => marker.remove());
            markers.current = [];
            connectionLabels.current.forEach(label => label.remove());
            connectionLabels.current = [];
            coverageCircles.current.forEach(circleId => {
              if (map.current?.getLayer(circleId)) {
                map.current.removeLayer(circleId);
                map.current.removeLayer(`${circleId}-border`);
                map.current.removeSource(circleId);
              }
            });
            coverageCircles.current = [];
            connections.forEach(conn => {
              const layerId = `line-${conn.from}-${conn.to}`;
              if (map.current?.getLayer(layerId)) {
                map.current.removeLayer(`${layerId}-glow`);
                map.current.removeLayer(layerId);
                map.current.removeSource(layerId);
              }
            });
            setNodes([]);
            setConnections([]);
            setValidationWarnings([]);
            setShowValidation(false);
            showNotification('Map cleared', 'info');
          }}
          variant="outline"
          size="sm"
        >
          Clear Map
        </Button>
        
        <div className="flex-1" />
        
        <div className="flex gap-2">
          <Input
            type="text"
            placeholder="Search location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && searchLocation()}
            className="w-48"
          />
          <Button onClick={searchLocation} disabled={isSearching} size="sm">
            <Search size={16} />
          </Button>
        </div>
      </div>

      {/* Cable Type Legend */}
      <div className="flex gap-2 flex-wrap items-center bg-muted/50 rounded-lg p-2">
        <span className="text-xs font-semibold text-muted-foreground">Cable Types:</span>
        {Object.values(CABLE_TYPES).map(cable => (
          <Badge 
            key={cable.id} 
            variant="outline" 
            className="text-xs"
            style={{ borderColor: cable.color, color: cable.color }}
          >
            <span 
              className="w-3 h-0.5 mr-1.5" 
              style={{ 
                background: cable.color,
                display: 'inline-block',
                borderStyle: cable.lineStyle === 'dashed' ? 'dashed' : cable.lineStyle === 'dotted' ? 'dotted' : 'solid',
              }} 
            />
            {cable.name}
          </Badge>
        ))}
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
              <p className="text-sm text-muted-foreground mt-1">
                {EQUIPMENT_CONFIG[selectedNodeType]?.description}
              </p>
            </Card>
          </div>
        )}
        
        {/* Manual Connection Mode Indicator */}
        {connectionMode === 'manual' && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <Card className="p-3 backdrop-blur-sm bg-background/95 shadow-lg border-2 border-primary">
              <span className="font-semibold">
                {selectedNodesForConnection.length === 0 
                  ? '🔵 Manual Mode: Click equipment to connect' 
                  : selectedNodesForConnection.length === 1
                  ? '🔵 Select second equipment to connect'
                  : 'Connecting...'}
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
                <Button variant="ghost" size="sm" onClick={() => setShowValidation(false)} className="h-6 w-6 p-0">
                  <X size={16} />
                </Button>
              </div>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {validationWarnings.map((warning, index) => (
                  <div key={index} className="p-2 rounded bg-destructive/10 text-sm border border-destructive/20">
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
                <Button variant="ghost" size="sm" onClick={() => setShowValidation(false)} className="h-6 w-6 p-0">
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
              left: `${Math.min(nodePopupPosition.x, window.innerWidth - 350)}px`,
              top: `${Math.min(nodePopupPosition.y, window.innerHeight - 400)}px`,
            }}
          >
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 border-primary min-w-[320px]">
              <div className="flex justify-between items-start mb-3">
                <h3 className="font-bold text-lg">Edit Equipment</h3>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setEditingNode(null); setNodePopupPosition(null); }}>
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
                    <span className="text-muted-foreground">Type:</span>
                    <Badge style={{ backgroundColor: EQUIPMENT_CONFIG[editingNode.type]?.color }}>{editingNode.type}</Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Price:</span>
                    <span className="font-semibold text-green-600">${editingNode.price.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Ports:</span>
                    <span className="font-semibold">
                      {editingNode.ports.filter(p => p.connectedTo !== null).length} / {editingNode.maxPorts} used
                    </span>
                  </div>
                  {editingNode.coverageRadius > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Coverage:</span>
                      <span className="font-semibold">{editingNode.coverageRadius} km radius</span>
                    </div>
                  )}
                </div>
                
                {/* Port Status */}
                {showPortInfo && (
                  <div className="border-t pt-3">
                    <div className="text-sm font-medium mb-2">Port Status:</div>
                    <div className="grid grid-cols-4 gap-1">
                      {editingNode.ports.slice(0, 16).map(port => {
                        const connectedNode = port.connectedTo ? nodes.find(n => n.id === port.connectedTo) : null;
                        return (
                          <div
                            key={port.portNumber}
                            className={`text-xs p-1 rounded text-center ${
                              port.connectedTo ? 'bg-green-500/20 text-green-700' : 'bg-muted text-muted-foreground'
                            }`}
                            title={connectedNode ? `Connected to ${connectedNode.name}` : 'Available'}
                          >
                            P{port.portNumber}
                          </div>
                        );
                      })}
                    </div>
                    {editingNode.maxPorts > 16 && (
                      <p className="text-xs text-muted-foreground mt-1">+{editingNode.maxPorts - 16} more ports</p>
                    )}
                  </div>
                )}
                
                <div className="space-y-2 border-t pt-3">
                  <label className="text-sm font-medium">Change Type:</label>
                  <select
                    className="w-full px-3 py-2 rounded-lg border-2 border-border bg-background text-sm"
                    onChange={(e) => updateNodeType(editingNode.id, e.target.value)}
                    defaultValue={editingNode.type}
                  >
                    {Object.entries(EQUIPMENT_CONFIG).map(([type, config]) => (
                      <option key={type} value={type}>
                        {type} (${config.price.toLocaleString()}) - {config.maxPorts} ports
                      </option>
                    ))}
                  </select>
                </div>
                
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => deleteNode(editingNode.id)}
                >
                  Delete Equipment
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
              left: `${Math.min(connectionPopupPosition.x, window.innerWidth - 350)}px`,
              top: `${Math.min(connectionPopupPosition.y, window.innerHeight - 350)}px`,
            }}
          >
            <Card className="p-4 backdrop-blur-sm bg-background/95 shadow-xl border-2 min-w-[300px]" style={{ borderColor: selectedConnection.cableType.color }}>
              <div className="flex justify-between items-start mb-3">
                <h3 className="font-bold text-lg">Connection Details</h3>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setSelectedConnection(null); setConnectionPopupPosition(null); }}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Badge style={{ backgroundColor: selectedConnection.cableType.color }}>
                    {selectedConnection.cableType.name}
                  </Badge>
                  <span className="text-sm text-muted-foreground">{selectedConnection.cableType.bandwidth}</span>
                </div>
                
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">From:</span>
                    <span className="font-semibold">
                      {nodes.find(n => n.id === selectedConnection.from)?.name} (P{selectedConnection.fromPort})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">To:</span>
                    <span className="font-semibold">
                      {nodes.find(n => n.id === selectedConnection.to)?.name} (P{selectedConnection.toPort})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cores:</span>
                    <span className="font-semibold">{selectedConnection.cableType.cores}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Distance:</span>
                    <span className="font-semibold">
                      {selectedConnection.distance >= 1 
                        ? `${selectedConnection.distance.toFixed(3)} km` 
                        : `${(selectedConnection.distance * 1000).toFixed(1)} m`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Loss/km:</span>
                    <span className="font-semibold">{selectedConnection.cableType.lossPerKm} dB/km</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Loss:</span>
                    <span className="font-semibold text-yellow-600">-{selectedConnection.powerLoss.toFixed(3)} dB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cable Cost:</span>
                    <span className="font-semibold text-green-600">${selectedConnection.cost.toFixed(2)}</span>
                  </div>
                </div>
                
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => deleteConnection(selectedConnection)}
                >
                  Delete Connection
                </Button>
              </div>
            </Card>
          </div>
        )}

        <div ref={mapContainer} className="absolute inset-0 rounded-lg shadow-lg" />
      </div>
    </div>
  );
};

export default GISMapping;
