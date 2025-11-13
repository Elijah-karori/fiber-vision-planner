import React, { useState } from 'react';
import { Plus, Trash2, Zap, AlertCircle, CheckCircle } from 'lucide-react';

interface Splitter {
  ratio: number;
  loss: number;
}

interface PowerBudgetCalculatorProps {
  showNotification: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const PowerBudgetCalculator: React.FC<PowerBudgetCalculatorProps> = ({ showNotification }) => {
  const [oltPower, setOltPower] = useState(2);
  const [fiberLength, setFiberLength] = useState(5);
  const [fiberLoss, setFiberLoss] = useState(0.3);
  const [splitters, setSplitters] = useState<Splitter[]>([{ ratio: 16, loss: 13.5 }]);
  const [connectorLoss, setConnectorLoss] = useState(0.5);
  const [onuClass, setOnuClass] = useState('B+');

  const onuSensitivity: Record<string, number> = {
    'B+': -27,
    'C+': -32,
    'C++': -35
  };

  const addSplitter = () => {
    setSplitters([...splitters, { ratio: 8, loss: 10.5 }]);
    showNotification('Splitter added successfully');
  };

  const removeSplitter = (index: number) => {
    setSplitters(splitters.filter((_, i) => i !== index));
    showNotification('Splitter removed', 'info');
  };

  const updateSplitter = (index: number, field: keyof Splitter, value: number) => {
    const newSplitters = [...splitters];
    newSplitters[index][field] = value;
    setSplitters(newSplitters);
  };

  const calculatePowerBudget = () => {
    let currentPower = oltPower;
    const steps = [];
    
    steps.push({
      step: 'OLT Output Power',
      power: currentPower,
      loss: 0,
      description: 'Starting power from OLT'
    });

    const totalFiberLoss = fiberLength * fiberLoss;
    currentPower -= totalFiberLoss;
    steps.push({
      step: `Fiber Loss (${fiberLength} km × ${fiberLoss} dB/km)`,
      power: currentPower,
      loss: totalFiberLoss,
      description: 'Attenuation in fiber cable'
    });

    splitters.forEach((splitter, idx) => {
      currentPower -= splitter.loss;
      steps.push({
        step: `Splitter ${idx + 1} (1:${splitter.ratio})`,
        power: currentPower,
        loss: splitter.loss,
        description: `Split into ${splitter.ratio} ports`
      });
    });

    const totalConnectors = 4;
    const totalConnectorLoss = connectorLoss * totalConnectors;
    currentPower -= totalConnectorLoss;
    steps.push({
      step: `Connectors (${totalConnectors} × ${connectorLoss} dB)`,
      power: currentPower,
      loss: totalConnectorLoss,
      description: 'SC/UPC or SC/APC connectors'
    });

    const finalPower = currentPower;
    const minSensitivity = onuSensitivity[onuClass];
    const powerMargin = finalPower - minSensitivity;
    const isViable = powerMargin >= 0;

    return { steps, finalPower, minSensitivity, powerMargin, isViable };
  };

  const results = calculatePowerBudget();

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Zap className="text-primary" />
              Network Parameters
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-2">OLT TX Power (dBm)</label>
                <input
                  type="number"
                  step="0.1"
                  value={oltPower}
                  onChange={(e) => setOltPower(parseFloat(e.target.value))}
                  className="w-full px-4 py-3 border-2 border-border rounded-lg focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Fiber Length (km)</label>
                <input
                  type="number"
                  step="0.1"
                  value={fiberLength}
                  onChange={(e) => setFiberLength(parseFloat(e.target.value))}
                  className="w-full px-4 py-3 border-2 border-border rounded-lg focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Fiber Loss (dB/km)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fiberLoss}
                  onChange={(e) => setFiberLoss(parseFloat(e.target.value))}
                  className="w-full px-4 py-3 border-2 border-border rounded-lg focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Connector Loss (dB)</label>
                <input
                  type="number"
                  step="0.1"
                  value={connectorLoss}
                  onChange={(e) => setConnectorLoss(parseFloat(e.target.value))}
                  className="w-full px-4 py-3 border-2 border-border rounded-lg focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">ONU Class</label>
                <select
                  value={onuClass}
                  onChange={(e) => setOnuClass(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-border rounded-lg focus:ring-2 focus:ring-primary"
                >
                  <option value="B+">B+ (-27 dBm)</option>
                  <option value="C+">C+ (-32 dBm)</option>
                  <option value="C++">C++ (-35 dBm)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold flex items-center gap-2">
                Splitters
              </h3>
              <button
                onClick={addSplitter}
                className="px-4 py-2 bg-primary text-white rounded-lg flex items-center gap-2 font-semibold hover:shadow-lg transition-all"
              >
                <Plus size={20} />
                Add
              </button>
            </div>

            <div className="space-y-3">
              {splitters.map((splitter, index) => (
                <div key={index} className="bg-white rounded-lg p-4 shadow">
                  <div className="flex justify-between items-center mb-3">
                    <span className="font-bold">Splitter {index + 1}</span>
                    {splitters.length > 1 && (
                      <button
                        onClick={() => removeSplitter(index)}
                        className="text-destructive hover:bg-red-50 p-2 rounded"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Ratio (1:N)</label>
                      <input
                        type="number"
                        value={splitter.ratio}
                        onChange={(e) => updateSplitter(index, 'ratio', parseInt(e.target.value))}
                        className="w-full px-3 py-2 border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Loss (dB)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={splitter.loss}
                        onChange={(e) => updateSplitter(index, 'loss', parseFloat(e.target.value))}
                        className="w-full px-3 py-2 border rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-6">
            <h3 className="text-xl font-bold mb-4">Power Budget Analysis</h3>
            
            <div className="space-y-3 mb-6">
              {results.steps.map((step, idx) => (
                <div key={idx} className="bg-white rounded-lg p-4 shadow">
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-semibold">{step.step}</span>
                    <span className="font-bold text-lg">{step.power.toFixed(2)} dBm</span>
                  </div>
                  {step.loss > 0 && (
                    <div className="text-sm text-destructive">Loss: -{step.loss.toFixed(2)} dB</div>
                  )}
                  <div className="text-xs text-muted-foreground mt-1">{step.description}</div>
                </div>
              ))}
            </div>

            <div className={`rounded-xl p-6 ${results.isViable ? 'bg-success' : 'bg-destructive'} text-white`}>
              <div className="flex items-center gap-3 mb-4">
                {results.isViable ? (
                  <CheckCircle size={32} />
                ) : (
                  <AlertCircle size={32} />
                )}
                <div>
                  <div className="text-2xl font-bold">
                    {results.isViable ? 'Network Viable' : 'Insufficient Power'}
                  </div>
                  <div className="text-sm opacity-90">Power margin: {results.powerMargin.toFixed(2)} dB</div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="opacity-90">Final Power</div>
                  <div className="text-xl font-bold">{results.finalPower.toFixed(2)} dBm</div>
                </div>
                <div>
                  <div className="opacity-90">Min Required</div>
                  <div className="text-xl font-bold">{results.minSensitivity.toFixed(2)} dBm</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PowerBudgetCalculator;
