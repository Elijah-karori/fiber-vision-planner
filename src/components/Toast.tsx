import React from 'react';
import { CheckCircle, Info, AlertCircle } from 'lucide-react';

interface ToastProps {
  show: boolean;
  message: string;
  type: 'success' | 'error' | 'info';
}

const Toast: React.FC<ToastProps> = ({ show, message, type }) => {
  if (!show) return null;

  const icons = {
    success: <CheckCircle size={24} />,
    error: <AlertCircle size={24} />,
    info: <Info size={24} />
  };

  const colors = {
    success: 'bg-success',
    error: 'bg-destructive',
    info: 'bg-primary'
  };

  return (
    <div className="fixed top-6 right-6 z-50 animate-fade-in">
      <div className={`${colors[type]} px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 text-white`}>
        {icons[type]}
        <span className="font-semibold">{message}</span>
      </div>
    </div>
  );
};

export default Toast;
