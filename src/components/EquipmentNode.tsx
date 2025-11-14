import React from 'react';
import { Handle, Position } from '@xyflow/react';

interface Equipment {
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

interface EquipmentNodeProps {
  data: {
    equipment: Equipment;
    calculatedPower: number;
  };
  selected?: boolean;
}

const EquipmentNode: React.FC<EquipmentNodeProps> = ({ data, selected }) => {
  const { equipment } = data;

  return (
    <div className="relative">
      <Handle type="target" position={Position.Top} className="w-3 h-3" />
      
      <div
        className={`px-4 py-3 rounded-xl border-2 transition-all min-w-[120px] ${
          selected
            ? 'border-accent shadow-lg scale-105'
            : 'border-border hover:border-primary/50'
        }`}
        style={{ backgroundColor: equipment.color }}
      >
        <div className="text-white text-center">
          <div className="font-bold text-sm mb-1">
            {equipment.type.substring(0, 3).toUpperCase()}
          </div>
          <div className="text-xs opacity-90 truncate max-w-[100px]">
            {equipment.name}
          </div>
        </div>
      </div>
      
      <Handle type="source" position={Position.Bottom} className="w-3 h-3" />
      
      {/* Tooltip on hover */}
      <div className="absolute -top-2 left-1/2 transform -translate-x-1/2 -translate-y-full opacity-0 hover:opacity-100 transition-opacity pointer-events-none z-50">
        <div className="bg-white rounded-lg shadow-xl p-3 border-2 border-primary max-w-xs whitespace-nowrap">
          <div className="flex items-center gap-2 mb-2">
            <div
              className="w-4 h-4 rounded-full"
              style={{ backgroundColor: equipment.color }}
            />
            <span className="font-bold text-sm">{equipment.name}</span>
          </div>
          <div className="text-xs space-y-1 text-left">
            <p><strong>Type:</strong> {equipment.type}</p>
            <p><strong>Manufacturer:</strong> {equipment.manufacturer}</p>
            {equipment.txPower && (
              <p><strong>TX Power:</strong> {equipment.txPower} dBm</p>
            )}
            {equipment.rxSensitivity && (
              <p><strong>RX Sensitivity:</strong> {equipment.rxSensitivity} dBm</p>
            )}
            {equipment.ports && (
              <p><strong>Ports:</strong> {equipment.ports}</p>
            )}
            {equipment.ratio && (
              <p><strong>Ratio:</strong> 1:{equipment.ratio}</p>
            )}
            <p className="text-primary font-bold mt-2">
              ${equipment.price.toLocaleString()}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EquipmentNode;
