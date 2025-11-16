import React, { useState } from 'react';
import { Cable, Network, Crown, Calculator, MapPin } from 'lucide-react';
import PowerBudgetCalculator from '@/components/PowerBudgetCalculator';
import NetworkDesigner from '@/components/NetworkDesigner';
import PaymentModal from '@/components/PaymentModal';
import Toast from '@/components/Toast';
import GISMapping from '@/components/GISMapping';

const Index = () => {
  const [isPaidPlan, setIsPaidPlan] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [activeTab, setActiveTab] = useState('calculator');
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const [testMode, setTestMode] = useState(false);

  const showNotification = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 p-6">
      <Toast 
        show={showToast}
        message={toastMessage}
        type={toastType}
      />

      <div className="max-w-7xl mx-auto">
        <header className="bg-white rounded-2xl shadow-xl p-6 mb-6">
          <div className="flex justify-between items-center flex-wrap gap-4">
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent flex items-center gap-3">
                <Network className="text-primary" size={42} />
                GPON Network Designer Pro
              </h1>
              <p className="text-muted-foreground mt-2 text-lg">Professional fiber optic network planning</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  if (!isPaidPlan && !testMode) {
                    showNotification('Upgrade to Pro for GIS mapping', 'info');
                    setShowPayment(true);
                  } else {
                    setActiveTab('gis');
                    showNotification('GIS Mapping opened', 'success');
                  }
                }}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all flex items-center gap-2"
              >
                <MapPin size={20} />
                Open Map
              </button>
              <button
                onClick={() => {
                  setTestMode(!testMode);
                  if (!testMode) {
                    showNotification('Test mode enabled - Pro features unlocked', 'info');
                  } else {
                    showNotification('Test mode disabled', 'info');
                  }
                }}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-secondary hover:bg-secondary/80 transition-all border-2 border-border"
              >
                {testMode ? '🔓 Test Mode ON' : '🔒 Enable Test Mode'}
              </button>
              {isPaidPlan || testMode ? (
                <div className="px-6 py-4 rounded-xl font-semibold flex items-center gap-3 bg-gradient-to-r from-yellow-400 to-orange-500 text-white shadow-lg">
                  <Crown size={24} />
                  <div>
                    <div>Pro Plan Active</div>
                    <div className="text-xs opacity-90">{testMode ? 'Test Mode' : 'Full access'}</div>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowPayment(true)}
                  className="px-8 py-4 rounded-xl font-bold flex items-center gap-3 bg-gradient-to-r from-primary to-accent text-white hover:shadow-2xl transition-all"
                >
                  <Crown size={24} />
                  Upgrade to Pro
                </button>
              )}
            </div>
          </div>
        </header>

        <div className="bg-white rounded-2xl shadow-xl mb-6">
          <div className="border-b border-border">
            <div className="flex gap-2 p-2">
              <button
                onClick={() => setActiveTab('calculator')}
                className={`flex-1 px-6 py-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all ${
                  activeTab === 'calculator'
                    ? 'bg-gradient-to-r from-primary to-accent text-white shadow-lg'
                    : 'text-muted-foreground hover:bg-secondary'
                }`}
              >
                <Calculator size={24} />
                Power Budget Calculator
              </button>
              <button
                onClick={() => setActiveTab('designer')}
                className={`flex-1 px-6 py-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all ${
                  activeTab === 'designer'
                    ? 'bg-gradient-to-r from-primary to-accent text-white shadow-lg'
                    : 'text-muted-foreground hover:bg-secondary'
                }`}
              >
                <Cable size={24} />
                Network Designer
              </button>
              <button
                onClick={() => {
                  if (!isPaidPlan && !testMode) {
                    showNotification('Upgrade to Pro for GIS mapping', 'info');
                    setShowPayment(true);
                  } else {
                    setActiveTab('gis');
                  }
                }}
                className={`flex-1 px-6 py-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all ${
                  activeTab === 'gis'
                    ? 'bg-gradient-to-r from-primary to-accent text-white shadow-lg'
                    : 'text-muted-foreground hover:bg-secondary'
                } ${!isPaidPlan && !testMode ? 'opacity-50' : ''}`}
              >
                <MapPin size={24} />
                GIS Mapping
                {!isPaidPlan && !testMode && <Crown size={18} className="text-yellow-500" />}
              </button>
            </div>
          </div>

          <div className="p-6">
            {activeTab === 'calculator' && (
              <PowerBudgetCalculator showNotification={showNotification} />
            )}
            {activeTab === 'designer' && (
              <NetworkDesigner showNotification={showNotification} isPaidPlan={isPaidPlan} />
            )}
            {activeTab === 'gis' && (isPaidPlan || testMode) && (
              <GISMapping showNotification={showNotification} />
            )}
          </div>
        </div>
      </div>

      {showPayment && (
        <PaymentModal
          onClose={() => setShowPayment(false)}
          onSuccess={() => {
            setIsPaidPlan(true);
            setShowPayment(false);
            showNotification('Welcome to Pro! All features unlocked', 'success');
          }}
          showNotification={showNotification}
        />
      )}
    </div>
  );
};

export default Index;
