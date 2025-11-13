import React, { useState } from 'react';
import { X, Settings } from 'lucide-react';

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

interface EquipmentLibraryProps {
  onClose: () => void;
  onSelect: (equipment: Equipment) => void;
}

const EquipmentLibrary: React.FC<EquipmentLibraryProps> = ({ onClose, onSelect }) => {
  const [selectedCategory, setSelectedCategory] = useState('OLT');

  const equipmentLibrary: Record<string, Equipment[]> = {
    OLT: [
      {
        id: 'olt_huawei_ma5800',
        name: 'Huawei MA5800-X7',
        manufacturer: 'Huawei',
        txPower: 5,
        rxSensitivity: -28,
        ports: 16,
        type: 'OLT',
        color: '#3b82f6',
        price: 15000
      },
      {
        id: 'olt_zte_c600',
        name: 'ZTE C600',
        manufacturer: 'ZTE',
        txPower: 4,
        rxSensitivity: -27,
        ports: 16,
        type: 'OLT',
        color: '#2563eb',
        price: 12000
      }
    ],
    Splitter: [
      {
        id: 'splitter_1_16',
        name: '1:16 PLC Splitter',
        manufacturer: 'Generic',
        ratio: 16,
        insertionLoss: 13.5,
        type: 'Splitter',
        color: '#8b5cf6',
        price: 65
      },
      {
        id: 'splitter_1_32',
        name: '1:32 PLC Splitter',
        manufacturer: 'Generic',
        ratio: 32,
        insertionLoss: 16.5,
        type: 'Splitter',
        color: '#7c3aed',
        price: 95
      }
    ],
    ONU: [
      {
        id: 'onu_huawei_hg8546m',
        name: 'Huawei HG8546M',
        manufacturer: 'Huawei',
        class: 'B+',
        rxSensitivity: -27,
        txPower: 2.5,
        type: 'ONU',
        color: '#10b981',
        price: 85
      }
    ]
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        <div className="bg-gradient-to-r from-primary to-accent p-6 text-white">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Settings size={32} className="animate-spin-slow" />
              <div>
                <h2 className="text-2xl font-bold">Equipment Library</h2>
                <p className="text-sm opacity-90">Select equipment to add to your network</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white hover:bg-opacity-20 rounded-lg transition-all"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="flex gap-2 mb-6">
            {Object.keys(equipmentLibrary).map(category => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={`px-6 py-3 rounded-xl font-semibold transition-all ${
                  selectedCategory === category
                    ? 'bg-gradient-to-r from-primary to-accent text-white shadow-lg'
                    : 'bg-secondary text-foreground hover:bg-secondary/80'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-4 max-h-96 overflow-y-auto">
            {equipmentLibrary[selectedCategory].map(equipment => (
              <div
                key={equipment.id}
                className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl p-6 cursor-pointer hover:shadow-xl transition-all border-2 border-transparent hover:border-primary"
                onClick={() => onSelect(equipment)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-bold text-lg">{equipment.name}</h3>
                    <p className="text-sm text-muted-foreground">{equipment.manufacturer}</p>
                  </div>
                  <div
                    className="w-12 h-12 rounded-full shadow-lg"
                    style={{ backgroundColor: equipment.color }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm mb-3">
                  {equipment.txPower && (
                    <div>
                      <span className="text-muted-foreground">TX Power:</span>
                      <span className="font-semibold ml-1">{equipment.txPower} dBm</span>
                    </div>
                  )}
                  {equipment.rxSensitivity && (
                    <div>
                      <span className="text-muted-foreground">RX Sens:</span>
                      <span className="font-semibold ml-1">{equipment.rxSensitivity} dBm</span>
                    </div>
                  )}
                  {equipment.ports && (
                    <div>
                      <span className="text-muted-foreground">Ports:</span>
                      <span className="font-semibold ml-1">{equipment.ports}</span>
                    </div>
                  )}
                  {equipment.ratio && (
                    <div>
                      <span className="text-muted-foreground">Ratio:</span>
                      <span className="font-semibold ml-1">1:{equipment.ratio}</span>
                    </div>
                  )}
                  {equipment.insertionLoss && (
                    <div>
                      <span className="text-muted-foreground">Loss:</span>
                      <span className="font-semibold ml-1">{equipment.insertionLoss} dB</span>
                    </div>
                  )}
                  {equipment.class && (
                    <div>
                      <span className="text-muted-foreground">Class:</span>
                      <span className="font-semibold ml-1">{equipment.class}</span>
                    </div>
                  )}
                </div>

                <div className="text-2xl font-bold text-primary">
                  ${equipment.price.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EquipmentLibrary;
