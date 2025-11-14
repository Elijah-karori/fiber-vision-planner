import React, { useState } from 'react';
import { X, Crown, CreditCard, CheckCircle, Eye, EyeOff } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

interface PaymentModalProps {
  onClose: () => void;
  onSuccess: () => void;
  showNotification: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const PaymentModal: React.FC<PaymentModalProps> = ({ onClose, onSuccess, showNotification }) => {
  const [paymentStep, setPaymentStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCVC, setCardCVC] = useState('');
  const [cardName, setCardName] = useState('');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [showCVC, setShowCVC] = useState(false);

  const formatCardNumber = (value: string) => {
    const v = value.replace(/\s+/g, '').replace(/[^0-9]/gi, '');
    const matches = v.match(/\d{4,16}/g);
    const match = (matches && matches[0]) || '';
    const parts = [];
    for (let i = 0; i < match.length; i += 4) {
      parts.push(match.substring(i, i + 4));
    }
    return parts.length ? parts.join(' ') : value;
  };

  const formatMpesaPhone = (value: string) => {
    let digits = value.replace(/\D/g, '');
    if (digits.startsWith('0')) {
      digits = '254' + digits.slice(1);
    }
    if (!digits.startsWith('254') && digits.length > 0) {
      digits = '254' + digits;
    }
    digits = digits.slice(0, 12);
    if (digits.length > 3) {
      let formatted = '+' + digits.slice(0, 3);
      if (digits.length > 6) {
        formatted += ' ' + digits.slice(3, 6);
        if (digits.length > 9) {
          formatted += ' ' + digits.slice(6, 9);
          if (digits.length > 9) {
            formatted += ' ' + digits.slice(9);
          }
        } else {
          formatted += ' ' + digits.slice(6);
        }
      } else {
        formatted += ' ' + digits.slice(3);
      }
      return formatted;
    }
    return digits.length > 0 ? '+' + digits : '';
  };

  const processPayment = async () => {
    setPaymentStep(2);
    if (paymentMethod === 'mpesa') {
      showNotification('STK Push sent to your phone', 'info');
      setTimeout(() => {
        setPaymentStep(3);
        showNotification('Payment confirmed!', 'success');
        setTimeout(() => {
          onSuccess();
        }, 2000);
      }, 4000);
    } else {
      setTimeout(() => {
        setPaymentStep(3);
        setTimeout(() => {
          onSuccess();
        }, 2000);
      }, 2000);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden">
        <ScrollArea className="h-full max-h-[90vh] p-8">
        {paymentStep === 1 && (
          <div>
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-lg"
            >
              <X size={24} />
            </button>

            <div className="text-center mb-6">
              <div className="w-20 h-20 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <Crown size={40} className="text-white" />
              </div>
              <h2 className="text-3xl font-bold text-foreground mb-2">Upgrade to Pro</h2>
              <p className="text-muted-foreground">Unlock all features</p>
            </div>

            <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl p-6 mb-6">
              <div className="flex justify-between items-center mb-4">
                <span className="text-foreground font-semibold">Pro Plan</span>
                <div className="text-right">
                  <div className="text-4xl font-bold text-primary">$49<span className="text-xl text-muted-foreground">/mo</span></div>
                  <div className="text-sm text-primary font-semibold">KES 6,300/mo</div>
                </div>
              </div>
              <ul className="space-y-2 text-sm text-foreground">
                <li className="flex items-center gap-2">
                  <CheckCircle size={18} className="text-success" />
                  <span>GIS mapping with GPS</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle size={18} className="text-success" />
                  <span>Full equipment library</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle size={18} className="text-success" />
                  <span>Export to PDF & KML</span>
                </li>
              </ul>
            </div>

            <div className="mb-6">
              <label className="block text-base font-bold text-foreground mb-3">Payment Method</label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setPaymentMethod('card')}
                  className={`p-5 border-3 rounded-xl transition-all ${
                    paymentMethod === 'card'
                      ? 'border-primary bg-indigo-50'
                      : 'border-border'
                  }`}
                >
                  <CreditCard size={32} className={`mx-auto mb-2 ${paymentMethod === 'card' ? 'text-primary' : 'text-muted-foreground'}`} />
                  <div className="font-bold text-foreground">Credit Card</div>
                </button>
                <button
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`p-5 border-3 rounded-xl transition-all ${
                    paymentMethod === 'mpesa'
                      ? 'border-success bg-green-50'
                      : 'border-border'
                  }`}
                >
                  <div className="text-4xl mx-auto mb-2">📱</div>
                  <div className="font-bold text-foreground">M-PESA</div>
                </button>
              </div>
            </div>

            {paymentMethod === 'card' && (
              <div className="space-y-4">
                <input
                  type="text"
                  placeholder="4242 4242 4242 4242"
                  maxLength={19}
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                  className="w-full px-4 py-3 border-2 border-border rounded-xl focus:ring-2 focus:ring-primary"
                />
                <div className="grid grid-cols-2 gap-4">
                  <input
                    type="text"
                    placeholder="MM/YY"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => {
                      let val = e.target.value.replace(/\D/g, '');
                      if (val.length >= 2) val = val.slice(0, 2) + '/' + val.slice(2, 4);
                      setCardExpiry(val);
                    }}
                    className="w-full px-4 py-3 border-2 border-border rounded-xl focus:ring-2 focus:ring-primary"
                  />
                  <div className="relative">
                    <input
                      type={showCVC ? "text" : "password"}
                      placeholder="123"
                      maxLength={3}
                      value={cardCVC}
                      onChange={(e) => setCardCVC(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-4 py-3 border-2 border-border rounded-xl focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCVC(!showCVC)}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground"
                    >
                      {showCVC ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Cardholder Name"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-border rounded-xl focus:ring-2 focus:ring-primary"
                />
              </div>
            )}

            {paymentMethod === 'mpesa' && (
              <div className="space-y-4">
                <div className="bg-green-50 border-2 border-success/20 rounded-xl p-5">
                  <div className="flex items-start gap-3">
                    <div className="text-3xl">📱</div>
                    <div>
                      <h4 className="font-bold text-foreground mb-1">M-PESA Payment</h4>
                      <p className="text-sm text-muted-foreground">You will receive an STK push</p>
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="+254 712 345 678"
                  value={mpesaPhone}
                  onChange={(e) => setMpesaPhone(formatMpesaPhone(e.target.value))}
                  className="w-full px-4 py-3 border-2 border-border rounded-xl focus:ring-2 focus:ring-primary"
                />
              </div>
            )}

            <div className="flex gap-3 mt-8">
              <button
                onClick={onClose}
                className="flex-1 px-6 py-4 border-2 border-border rounded-xl font-bold text-foreground hover:bg-secondary transition-all"
              >
                Cancel
              </button>
              <button
                onClick={processPayment}
                disabled={
                  paymentMethod === 'card'
                    ? !cardNumber || !cardExpiry || !cardCVC || !cardName
                    : !mpesaPhone || mpesaPhone.length < 17
                }
                className="flex-1 px-6 py-4 bg-gradient-to-r from-primary to-accent text-white rounded-xl font-bold disabled:opacity-50 hover:shadow-lg transition-all"
              >
                {paymentMethod === 'card' ? 'Subscribe' : 'Pay with M-PESA'}
              </button>
            </div>
          </div>
        )}

        {paymentStep === 2 && (
          <div className="text-center py-12">
            {paymentMethod === 'mpesa' ? (
              <div>
                <div className="text-5xl mb-4">📱</div>
                <h3 className="text-2xl font-bold mb-2">Check Your Phone</h3>
                <p className="text-muted-foreground">STK push sent to {mpesaPhone}</p>
              </div>
            ) : (
              <div>
                <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <h3 className="text-2xl font-bold">Processing...</h3>
              </div>
            )}
          </div>
        )}

        {paymentStep === 3 && (
          <div className="text-center py-12">
            <CheckCircle size={64} className="mx-auto text-success mb-4" />
            <h3 className="text-2xl font-bold mb-2">Payment Successful!</h3>
            <p className="text-muted-foreground">Activating your Pro plan...</p>
          </div>
        )}
        </ScrollArea>
      </div>
    </div>
  );
};

export default PaymentModal;
