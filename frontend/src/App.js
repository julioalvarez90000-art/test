import React, { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './App.css';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog';
import { toast } from './hooks/use-toast';
import { Toaster } from './components/ui/toaster';
import { 
  Users, 
  ChefHat, 
  UtensilsCrossed, 
  CreditCard, 
  PlusCircle, 
  Clock, 
  CheckCircle, 
  AlertCircle,
  ShoppingCart,
  Trash2,
  Eye,
  BarChart3,
  LogOut,
  Menu as MenuIcon
} from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Auth Context
const AuthContext = createContext();

const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      if (token) {
        try {
          axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          const response = await axios.get(`${API}/auth/me`);
          setUser(response.data);
        } catch (error) {
          localStorage.removeItem('token');
          setToken(null);
          delete axios.defaults.headers.common['Authorization'];
        }
      }
      setLoading(false);
    };

    initAuth();
  }, [token]);

  const login = async (username, password) => {
    try {
      const response = await axios.post(`${API}/auth/login`, { username, password });
      const { access_token, user: userData } = response.data;
      
      localStorage.setItem('token', access_token);
      setToken(access_token);
      setUser(userData);
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      
      toast({
        title: "¡Bienvenido!",
        description: `Hola ${userData.full_name}`,
      });
      
      return userData;
    } catch (error) {
      throw new Error(error.response?.data?.detail || 'Error al iniciar sesión');
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
    toast({
      title: "Sesión cerrada",
      description: "Has cerrado sesión exitosamente",
    });
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

// WebSocket Hook
const useWebSocket = () => {
  const [socket, setSocket] = useState(null);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    const wsUrl = BACKEND_URL.replace('https://', 'wss://').replace('http://', 'ws://');
    const ws = new WebSocket(`${wsUrl}/ws`);

    ws.onopen = () => {
      console.log('WebSocket connected');
      setSocket(ws);
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'new_order' || data.type === 'order_status_updated') {
        setOrders(prev => {
          const updated = prev.filter(order => order.id !== data.order.id);
          return [...updated, data.order].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        });
        
        if (data.type === 'new_order') {
          toast({
            title: "¡Nueva Orden!",
            description: `Mesa ${data.order.table_number} - ${data.order.waiter_name}`,
          });
        } else {
          toast({
            title: "Estado Actualizado",
            description: `Mesa ${data.order.table_number} - ${data.order.status}`,
          });
        }
      }
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setSocket(null);
    };

    return () => {
      ws.close();
    };
  }, []);

  return { socket, orders, setOrders };
};

// Login Component
const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const user = await login(username, password);
      // Redirect based on role
      switch (user.role) {
        case 'admin':
          navigate('/admin');
          break;
        case 'mesero':
          navigate('/waiter');
          break;
        case 'cocinero':
          navigate('/kitchen');
          break;
        case 'cajero':
          navigate('/cashier');
          break;
        default:
          navigate('/');
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-red-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Card className="shadow-xl border-0 bg-white/95 backdrop-blur-sm">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto w-16 h-16 bg-gradient-to-br from-orange-500 to-red-500 rounded-full flex items-center justify-center mb-4">
              <UtensilsCrossed className="w-8 h8 text-white" />
            </div>
            <CardTitle className="text-2xl font-bold text-gray-900">TacoPOS</CardTitle>
            <p className="text-gray-600">Sistema de Punto de Venta</p>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Usuario</label>
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ingresa tu usuario"
                  required
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">Contraseña</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  required
                  className="h-11"
                />
              </div>
              <Button 
                type="submit" 
                className="w-full h-11 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-medium"
                disabled={loading}
              >
                {loading ? 'Iniciando...' : 'Iniciar Sesión'}
              </Button>
            </form>
            
            <div className="mt-6 p-4 bg-gray-50 rounded-lg">
              <p className="text-sm font-medium text-gray-700 mb-2">Usuarios de prueba:</p>
              <div className="text-xs text-gray-600 space-y-1">
                <div><strong>Admin:</strong> admin / admin123</div>
                <div><strong>Mesero:</strong> mesero1 / mesero123</div>
                <div><strong>Cocinero:</strong> cocinero1 / cocina123</div>
                <div><strong>Cajero:</strong> cajero1 / caja123</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

// Dashboard Layout
const DashboardLayout = ({ children, title, role }) => {
  const { user, logout } = useAuth();
  
  const roleColors = {
    admin: 'from-purple-500 to-indigo-500',
    mesero: 'from-blue-500 to-cyan-500',
    cocinero: 'from-orange-500 to-red-500',
    cajero: 'from-green-500 to-emerald-500'
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className={`bg-gradient-to-r ${roleColors[role]} text-white shadow-lg`}>
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <UtensilsCrossed className="w-8 h-8" />
              <div>
                <h1 className="text-xl font-bold">{title}</h1>
                <p className="text-sm opacity-90">{user?.full_name}</p>
              </div>
            </div>
            <Button onClick={logout} variant="ghost" className="text-white hover:bg-white/20">
              <LogOut className="w-4 h-4 mr-2" />
              Salir
            </Button>
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 py-6">
        {children}
      </main>
    </div>
  );
};

// Waiter Dashboard
const WaiterDashboard = () => {
  const [menuItems, setMenuItems] = useState([]);
  const [cart, setCart] = useState([]);
  const [tableNumber, setTableNumber] = useState('');
  const [orderComments, setOrderComments] = useState('');
  const [orders, setOrders] = useState([]);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const { orders: wsOrders } = useWebSocket();

  useEffect(() => {
    fetchMenuItems();
    fetchMyOrders();
  }, []);

  useEffect(() => {
    // Update orders from WebSocket
    setOrders(wsOrders.filter(order => !['pagado', 'cancelado'].includes(order.status)));
  }, [wsOrders]);

  const fetchMenuItems = async () => {
    try {
      const response = await axios.get(`${API}/menu`);
      setMenuItems(response.data);
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo cargar el menú",
        variant: "destructive",
      });
    }
  };

  const fetchMyOrders = async () => {
    try {
      const response = await axios.get(`${API}/orders`);
      setOrders(response.data.filter(order => order.status !== 'pagado'));
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const addToCart = (item) => {
    const existingItem = cart.find(cartItem => cartItem.menu_item_id === item.id);
    if (existingItem) {
      setCart(cart.map(cartItem =>
        cartItem.menu_item_id === item.id
          ? { ...cartItem, quantity: cartItem.quantity + 1, total_price: (cartItem.quantity + 1) * cartItem.unit_price }
          : cartItem
      ));
    } else {
      setCart([...cart, {
        menu_item_id: item.id,
        menu_item_name: item.name,
        quantity: 1,
        unit_price: item.price,
        total_price: item.price
      }]);
    }
  };

  const removeFromCart = (itemId) => {
    setCart(cart.filter(item => item.menu_item_id !== itemId));
  };

  const updateQuantity = (itemId, newQuantity) => {
    if (newQuantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    
    setCart(cart.map(item =>
      item.menu_item_id === itemId
        ? { ...item, quantity: newQuantity, total_price: newQuantity * item.unit_price }
        : item
    ));
  };

  const getTotalAmount = () => {
    return cart.reduce((total, item) => total + item.total_price, 0);
  };

  const submitOrder = async () => {
    if (!tableNumber || cart.length === 0) {
      toast({
        title: "Error",
        description: "Selecciona una mesa y agrega productos",
        variant: "destructive",
      });
      return;
    }

    try {
      const orderData = {
        table_number: parseInt(tableNumber),
        items: cart,
        comments: orderComments || null
      };

      await axios.post(`${API}/orders`, orderData);
      
      toast({
        title: "¡Orden enviada!",
        description: `Orden para mesa ${tableNumber} enviada a cocina`,
      });

      setCart([]);
      setTableNumber('');
      setOrderComments('');
      setShowNewOrder(false);
      fetchMyOrders();
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo enviar la orden",
        variant: "destructive",
      });
    }
  };

  const markOrderDelivered = async (orderId) => {
    try {
      await axios.put(`${API}/orders/${orderId}/status`, { status: 'entregado' });
      toast({
        title: "Orden entregada",
        description: "La orden ha sido marcada como entregada",
      });
      fetchMyOrders();
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo marcar como entregada",
        variant: "destructive",
      });
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pendiente': return 'bg-yellow-100 text-yellow-800';
      case 'en_preparacion': return 'bg-blue-100 text-blue-800';
      case 'listo': return 'bg-green-100 text-green-800';
      case 'entregado': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pendiente': return <Clock className="w-4 h-4" />;
      case 'en_preparacion': return <ChefHat className="w-4 h-4" />;
      case 'listo': return <CheckCircle className="w-4 h-4" />;
      case 'entregado': return <Eye className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };

  return (
    <DashboardLayout title="Panel del Mesero" role="mesero">
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold text-gray-900">Mis Órdenes</h2>
          <Dialog open={showNewOrder} onOpenChange={setShowNewOrder}>
            <DialogTrigger asChild>
              <Button className="bg-blue-500 hover:bg-blue-600">
                <PlusCircle className="w-4 h-4 mr-2" />
                Nueva Orden
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Crear Nueva Orden</DialogTitle>
              </DialogHeader>
              
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <div className="mb-4 grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Número de Mesa</label>
                      <Input
                        type="number"
                        value={tableNumber}
                        onChange={(e) => setTableNumber(e.target.value)}
                        placeholder="Ej: 5"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">Comentarios Especiales</label>
                      <Input
                        type="text"
                        value={orderComments}
                        onChange={(e) => setOrderComments(e.target.value)}
                        placeholder="Ej: Carne bien cocida, sin cebolla..."
                      />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {menuItems.map((item) => (
                      <Card key={item.id} className="hover:shadow-md transition-shadow">
                        <CardContent className="p-4">
                          <div className="flex items-center space-x-4">
                            <img
                              src={item.image_url}
                              alt={item.name}
                              className="w-16 h-16 object-cover rounded-lg"
                            />
                            <div className="flex-1">
                              <h3 className="font-semibold">{item.name}</h3>
                              <p className="text-sm text-gray-600">{item.description}</p>
                              <p className="text-lg font-bold text-green-600">${item.price}</p>
                            </div>
                            <Button
                              onClick={() => addToCart(item)}
                              size="sm"
                              className="bg-orange-500 hover:bg-orange-600"
                            >
                              <PlusCircle className="w-4 h-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
                
                <div className="lg:col-span-1">
                  <Card className="sticky top-0">
                    <CardHeader>
                      <CardTitle className="flex items-center">
                        <ShoppingCart className="w-5 h-5 mr-2" />
                        Carrito
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {cart.length === 0 ? (
                        <p className="text-gray-500 text-center py-4">No hay productos</p>
                      ) : (
                        <div className="space-y-4">
                          {cart.map((item) => (
                            <div key={item.menu_item_id} className="flex items-center justify-between">
                              <div className="flex-1">
                                <p className="font-medium text-sm">{item.menu_item_name}</p>
                                <p className="text-green-600 font-bold">${item.total_price}</p>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => updateQuantity(item.menu_item_id, item.quantity - 1)}
                                >
                                  -
                                </Button>
                                <span className="w-8 text-center">{item.quantity}</span>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => updateQuantity(item.menu_item_id, item.quantity + 1)}
                                >
                                  +
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => removeFromCart(item.menu_item_id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                          
                          <div className="border-t pt-4">
                            <div className="flex justify-between text-lg font-bold">
                              <span>Total:</span>
                              <span className="text-green-600">${getTotalAmount()}</span>
                            </div>
                            <Button
                              onClick={submitOrder}
                              className="w-full mt-4 bg-green-500 hover:bg-green-600"
                              disabled={!tableNumber || cart.length === 0}
                            >
                              Enviar Orden
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {orders.map((order) => (
            <Card key={order.id} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-lg">Mesa {order.table_number}</CardTitle>
                    <p className="text-sm text-gray-600">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Badge className={`${getStatusColor(order.status)} flex items-center gap-1`}>
                    {getStatusIcon(order.status)}
                    {order.status.replace('_', ' ')}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {order.items.map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span>{item.quantity}x {item.menu_item_name}</span>
                      <span>${item.total_price}</span>
                    </div>
                  ))}
                </div>
                {order.comments && (
                  <div className="mt-3 p-2 bg-gray-50 rounded text-sm">
                    <strong>Comentarios:</strong> {order.comments}
                  </div>
                )}
                <div className="border-t mt-3 pt-3">
                  <div className="flex justify-between font-bold mb-3">
                    <span>Total:</span>
                    <span className="text-green-600">${order.total_amount}</span>
                  </div>
                  {order.status === 'listo' && (
                    <Button
                      onClick={() => markOrderDelivered(order.id)}
                      className="w-full bg-purple-500 hover:bg-purple-600"
                      size="sm"
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      Marcar como Entregado
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        
        {orders.length === 0 && (
          <div className="text-center py-12">
            <UtensilsCrossed className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No tienes órdenes activas</p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

// Kitchen Dashboard
const KitchenDashboard = () => {
  const [orders, setOrders] = useState([]);
  const { orders: wsOrders } = useWebSocket();

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    // Update orders from WebSocket
    setOrders(wsOrders.filter(order => ['pendiente', 'en_preparacion', 'listo'].includes(order.status)));
  }, [wsOrders]);

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API}/orders`);
      setOrders(response.data);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    try {
      await axios.put(`${API}/orders/${orderId}/status`, { status: newStatus });
      
      // Update local state immediately
      setOrders(prevOrders => 
        prevOrders.map(order => 
          order.id === orderId 
            ? { ...order, status: newStatus, updated_at: new Date().toISOString() }
            : order
        )
      );
      
      toast({
        title: "Estado actualizado",
        description: `Orden actualizada a: ${newStatus.replace('_', ' ')}`,
      });
      
      // Refetch orders to ensure consistency
      fetchOrders();
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo actualizar el estado",
        variant: "destructive",
      });
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pendiente': return 'border-l-yellow-500 bg-yellow-50';
      case 'en_preparacion': return 'border-l-blue-500 bg-blue-50';
      case 'listo': return 'border-l-green-500 bg-green-50';
      default: return 'border-l-gray-500 bg-gray-50';
    }
  };

  const getNextStatus = (currentStatus) => {
    switch (currentStatus) {
      case 'pendiente': return 'en_preparacion';
      case 'en_preparacion': return 'listo';
      default: return currentStatus;
    }
  };

  const getStatusButtonText = (status) => {
    switch (status) {
      case 'pendiente': return 'Iniciar Preparación';
      case 'en_preparacion': return 'Marcar Listo';
      case 'listo': return 'Completado';
      default: return 'Actualizar';
    }
  };

  return (
    <DashboardLayout title="Panel de Cocina" role="cocinero">
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold text-gray-900">Órdenes Activas</h2>
          <div className="flex space-x-2">
            <Badge variant="outline" className="text-yellow-600">
              <Clock className="w-4 h-4 mr-1" />
              Pendientes: {orders.filter(o => o.status === 'pendiente').length}
            </Badge>
            <Badge variant="outline" className="text-blue-600">
              <ChefHat className="w-4 h-4 mr-1" />
              En preparación: {orders.filter(o => o.status === 'en_preparacion').length}
            </Badge>
            <Badge variant="outline" className="text-green-600">
              <CheckCircle className="w-4 h-4 mr-1" />
              Listos: {orders.filter(o => o.status === 'listo').length}
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {['pendiente', 'en_preparacion', 'listo'].map((status) => (
            <div key={status} className="space-y-4">
              <h3 className="font-semibold text-lg capitalize text-center p-3 bg-gray-100 rounded-lg">
                {status.replace('_', ' ')}
              </h3>
              
              {orders
                .filter(order => order.status === status)
                .map((order) => (
                  <Card key={order.id} className={`${getStatusColor(order.status)} border-l-4`}>
                    <CardHeader className="pb-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle className="text-lg">Mesa {order.table_number}</CardTitle>
                          <p className="text-sm text-gray-600">{order.waiter_name}</p>
                          <p className="text-xs text-gray-500">
                            {new Date(order.created_at).toLocaleTimeString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-green-600">${order.total_amount}</p>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 mb-4">
                        {order.items.map((item, index) => (
                          <div key={index} className="flex justify-between">
                            <span className="font-medium">{item.quantity}x {item.menu_item_name}</span>
                          </div>
                        ))}
                      </div>
                      
                      {status !== 'listo' && (
                        <Button
                          onClick={() => updateOrderStatus(order.id, getNextStatus(order.status))}
                          className="w-full"
                          variant={status === 'pendiente' ? 'default' : 'default'}
                        >
                          {getStatusButtonText(order.status)}
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))}
              
              {orders.filter(order => order.status === status).length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <ChefHat className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No hay órdenes {status.replace('_', ' ')}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};

// Cashier Dashboard
const CashierDashboard = () => {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('efectivo');
  const [tipAmount, setTipAmount] = useState(0);
  const { orders: wsOrders } = useWebSocket();

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    // Update orders from WebSocket
    setOrders(wsOrders.filter(order => ['listo', 'entregado', 'pagado'].includes(order.status)));
  }, [wsOrders]);

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API}/orders`);
      setOrders(response.data);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const processPayment = async () => {
    if (!selectedOrder) return;

    try {
      const finalAmount = selectedOrder.total_amount + (parseFloat(tipAmount) || 0);
      
      await axios.post(`${API}/orders/${selectedOrder.id}/payment`, {
        payment_method: paymentMethod,
        tip_amount: parseFloat(tipAmount) || 0
      });

      // Generate and show ticket
      generateTicket(selectedOrder, paymentMethod, parseFloat(tipAmount) || 0, finalAmount);

      toast({
        title: "¡Pago procesado!",
        description: `Mesa ${selectedOrder.table_number} - $${finalAmount}`,
      });

      setSelectedOrder(null);
      setTipAmount(0);
      fetchOrders();
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo procesar el pago",
        variant: "destructive",
      });
    }
  };

  const generateTicket = (order, paymentMethod, tip, finalAmount) => {
    const ticketContent = `
      <div style="width: 300px; font-family: monospace; padding: 20px; margin: 0 auto;">
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 10px;">
          <h2 style="margin: 0;">🌮 TacoPOS</h2>
          <p style="margin: 5px 0;">Sistema de Punto de Venta</p>
        </div>
        
        <div style="margin-bottom: 10px;">
          <p><strong>Mesa:</strong> ${order.table_number}</p>
          <p><strong>Mesero:</strong> ${order.waiter_name}</p>
          <p><strong>Fecha:</strong> ${new Date().toLocaleString()}</p>
          <p><strong>Orden ID:</strong> ${order.id.slice(-8)}</p>
        </div>
        
        <div style="border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 10px 0; margin: 10px 0;">
          ${order.items.map(item => `
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
              <span>${item.quantity}x ${item.menu_item_name}</span>
              <span>$${item.total_price}</span>
            </div>
          `).join('')}
        </div>
        
        <div style="margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between;">
            <span>Subtotal:</span>
            <span>$${order.total_amount}</span>
          </div>
          ${tip > 0 ? `
            <div style="display: flex; justify-content: space-between;">
              <span>Propina:</span>
              <span>$${tip}</span>
            </div>
          ` : ''}
          <div style="display: flex; justify-content: space-between; font-weight: bold; border-top: 1px solid #000; padding-top: 5px; margin-top: 5px;">
            <span>TOTAL:</span>
            <span>$${finalAmount}</span>
          </div>
        </div>
        
        <div style="text-align: center; margin-top: 15px;">
          <p><strong>Método de Pago:</strong> ${paymentMethod.toUpperCase()}</p>
          <p style="margin-top: 15px; font-size: 12px;">¡Gracias por su preferencia!</p>
          <p style="font-size: 12px;">🌮 ¡Vuelva pronto! 🌮</p>
        </div>
      </div>
    `;

    // Open ticket in new window for printing
    const ticketWindow = window.open('', '_blank', 'width=400,height=600');
    ticketWindow.document.write(`
      <html>
        <head>
          <title>Ticket - Mesa ${order.table_number}</title>
          <style>
            body { margin: 0; padding: 20px; font-family: monospace; }
            @media print {
              body { margin: 0; padding: 0; }
            }
          </style>
        </head>
        <body>
          ${ticketContent}
          <script>
            window.onload = function() {
              window.print();
            }
          </script>
        </body>
      </html>
    `);
    ticketWindow.document.close();
  };

  const readyOrders = orders.filter(order => order.status === 'listo');
  const paidOrders = orders.filter(order => order.status === 'pagado').slice(0, 10);

  return (
    <DashboardLayout title="Panel de Caja" role="cajero">
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Ready Orders */}
          <div>
            <h3 className="text-xl font-bold mb-4 text-gray-900">Órdenes Listas para Pago</h3>
            <div className="space-y-4">
              {readyOrders.map((order) => (
                <Card key={order.id} className="hover:shadow-lg transition-shadow cursor-pointer"
                      onClick={() => setSelectedOrder(order)}>
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-semibold text-lg">Mesa {order.table_number}</h4>
                        <p className="text-sm text-gray-600">{order.waiter_name}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(order.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-2xl text-green-600">${order.total_amount}</p>
                        <Badge className="bg-green-100 text-green-800">
                          <CheckCircle className="w-4 h-4 mr-1" />
                          Listo
                        </Badge>
                      </div>
                    </div>
                    
                    <div className="mt-3 pt-3 border-t">
                      {order.items.map((item, index) => (
                        <div key={index} className="flex justify-between text-sm">
                          <span>{item.quantity}x {item.menu_item_name}</span>
                          <span>${item.total_price}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
              
              {readyOrders.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <CreditCard className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No hay órdenes listas para pago</p>
                </div>
              )}
            </div>
          </div>

          {/* Payment Process */}
          <div>
            <h3 className="text-xl font-bold mb-4 text-gray-900">Procesar Pago</h3>
            {selectedOrder ? (
              <Card>
                <CardHeader>
                  <CardTitle>Mesa {selectedOrder.table_number}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    {selectedOrder.items.map((item, index) => (
                      <div key={index} className="flex justify-between">
                        <span>{item.quantity}x {item.menu_item_name}</span>
                        <span>${item.total_price}</span>
                      </div>
                    ))}
                  </div>
                  
                  <div className="border-t pt-4">
                    <div className="flex justify-between text-lg font-semibold">
                      <span>Subtotal:</span>
                      <span>${selectedOrder.total_amount}</span>
                    </div>
                    
                    <div className="mt-4 space-y-3">
                      <div>
                        <label className="block text-sm font-medium mb-2">Propina</label>
                        <Input
                          type="number"
                          value={tipAmount}
                          onChange={(e) => setTipAmount(e.target.value)}
                          placeholder="0.00"
                          step="0.01"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium mb-2">Método de Pago</label>
                        <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="efectivo">Efectivo</SelectItem>
                            <SelectItem value="tarjeta">Tarjeta</SelectItem>
                            <SelectItem value="transferencia">Transferencia</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    
                    <div className="flex justify-between text-xl font-bold mt-4 pt-4 border-t">
                      <span>Total:</span>
                      <span className="text-green-600">
                        ${selectedOrder.total_amount + (parseFloat(tipAmount) || 0)}
                      </span>
                    </div>
                    
                    <div className="flex space-x-3 mt-6">
                      <Button
                        onClick={() => setSelectedOrder(null)}
                        variant="outline"
                        className="flex-1"
                      >
                        Cancelar
                      </Button>
                      <Button
                        onClick={processPayment}
                        className="flex-1 bg-green-500 hover:bg-green-600"
                      >
                        💳 Procesar Pago y Generar Ticket
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="text-center py-12 text-gray-500">
                <CreditCard className="w-16 h-16 mx-auto mb-4 opacity-50" />
                <p>Selecciona una orden para procesar el pago</p>
              </div>
            )}
          </div>
        </div>

        {/* Recent Payments */}
        {paidOrders.length > 0 && (
          <div>
            <h3 className="text-xl font-bold mb-4 text-gray-900">Últimos Pagos</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {paidOrders.map((order) => (
                <Card key={order.id} className="bg-green-50 border-green-200">
                  <CardContent className="p-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-semibold">Mesa {order.table_number}</p>
                        <p className="text-sm text-gray-600">{order.payment_method}</p>
                      </div>
                      <p className="font-bold text-green-600">${order.final_amount || order.total_amount}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

// Admin Dashboard
const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [users, setUsers] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [salesReport, setSalesReport] = useState(null);
  const [orders, setOrders] = useState([]);
  const [showNewMenuItem, setShowNewMenuItem] = useState(false);
  const [showNewUser, setShowNewUser] = useState(false);
  const [newMenuItem, setNewMenuItem] = useState({
    name: '',
    description: '',
    price: '',
    category: '',
    image_url: ''
  });
  const [newUser, setNewUser] = useState({
    username: '',
    email: '',
    full_name: '',
    password: '',
    role: 'mesero'
  });

  useEffect(() => {
    fetchUsers();
    fetchMenuItems();
    fetchSalesReport();
    fetchAllOrders();
  }, []);

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${API}/users`);
      setUsers(response.data);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const fetchMenuItems = async () => {
    try {
      const response = await axios.get(`${API}/menu`);
      setMenuItems(response.data);
    } catch (error) {
      console.error('Error fetching menu:', error);
    }
  };

  const fetchSalesReport = async () => {
    try {
      const response = await axios.get(`${API}/reports/sales`);
      setSalesReport(response.data);
    } catch (error) {
      console.error('Error fetching sales report:', error);
    }
  };

  const fetchAllOrders = async () => {
    try {
      const response = await axios.get(`${API}/orders`);
      setOrders(response.data);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const createMenuItem = async () => {
    try {
      await axios.post(`${API}/menu`, {
        ...newMenuItem,
        price: parseFloat(newMenuItem.price)
      });
      
      toast({
        title: "¡Platillo creado!",
        description: `${newMenuItem.name} ha sido agregado al menú`,
      });
      
      setNewMenuItem({
        name: '',
        description: '',
        price: '',
        category: '',
        image_url: ''
      });
      setShowNewMenuItem(false);
      fetchMenuItems();
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo crear el platillo",
        variant: "destructive",
      });
    }
  };

  const createUser = async () => {
    try {
      await axios.post(`${API}/auth/register`, newUser);
      
      toast({
        title: "¡Usuario creado!",
        description: `${newUser.full_name} ha sido registrado`,
      });
      
      setNewUser({
        username: '',
        email: '',
        full_name: '',
        password: '',
        role: 'mesero'
      });
      setShowNewUser(false);
      fetchUsers();
    } catch (error) {
      toast({
        title: "Error",
        description: error.response?.data?.detail || "No se pudo crear el usuario",
        variant: "destructive",
      });
    }
  };

  const deleteUser = async (userId) => {
    try {
      await axios.delete(`${API}/users/${userId}`);
      toast({
        title: "Usuario eliminado",
        description: "El usuario ha sido desactivado",
      });
      fetchUsers();
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo eliminar el usuario",
        variant: "destructive",
      });
    }
  };

  return (
    <DashboardLayout title="Panel de Administración" role="admin">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Resumen</TabsTrigger>
          <TabsTrigger value="menu">Menú</TabsTrigger>
          <TabsTrigger value="users">Usuarios</TabsTrigger>
          <TabsTrigger value="orders">Órdenes</TabsTrigger>
          <TabsTrigger value="reports">Reportes</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <BarChart3 className="w-8 h-8 text-blue-500" />
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-600">Ventas Hoy</p>
                    <p className="text-2xl font-bold">${salesReport?.total_sales || 0}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <UtensilsCrossed className="w-8 h-8 text-green-500" />
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-600">Órdenes</p>
                    <p className="text-2xl font-bold">{salesReport?.total_orders || 0}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <MenuIcon className="w-8 h-8 text-orange-500" />
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-600">Platillos</p>
                    <p className="text-2xl font-bold">{menuItems.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <Users className="w-8 h-8 text-purple-500" />
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-600">Usuarios</p>
                    <p className="text-2xl font-bold">{users.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="menu" className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-bold">Gestión de Menú</h3>
            <Dialog open={showNewMenuItem} onOpenChange={setShowNewMenuItem}>
              <DialogTrigger asChild>
                <Button>
                  <PlusCircle className="w-4 h-4 mr-2" />
                  Agregar Platillo
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Nuevo Platillo</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Nombre</label>
                    <Input
                      value={newMenuItem.name}
                      onChange={(e) => setNewMenuItem({...newMenuItem, name: e.target.value})}
                      placeholder="Nombre del platillo"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Descripción</label>
                    <Input
                      value={newMenuItem.description}
                      onChange={(e) => setNewMenuItem({...newMenuItem, description: e.target.value})}
                      placeholder="Descripción del platillo"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Precio</label>
                      <Input
                        type="number"
                        step="0.01"
                        value={newMenuItem.price}
                        onChange={(e) => setNewMenuItem({...newMenuItem, price: e.target.value})}
                        placeholder="0.00"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">Categoría</label>
                      <Select 
                        value={newMenuItem.category} 
                        onValueChange={(value) => setNewMenuItem({...newMenuItem, category: value})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Tacos">Tacos</SelectItem>
                          <SelectItem value="Quesadillas">Quesadillas</SelectItem>
                          <SelectItem value="Bebidas">Bebidas</SelectItem>
                          <SelectItem value="Postres">Postres</SelectItem>
                          <SelectItem value="Extras">Extras</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">URL de Imagen</label>
                    <Input
                      value={newMenuItem.image_url}
                      onChange={(e) => setNewMenuItem({...newMenuItem, image_url: e.target.value})}
                      placeholder="https://..."
                    />
                  </div>
                  <div className="flex space-x-3 pt-4">
                    <Button 
                      variant="outline" 
                      onClick={() => setShowNewMenuItem(false)}
                      className="flex-1"
                    >
                      Cancelar
                    </Button>
                    <Button 
                      onClick={createMenuItem}
                      className="flex-1"
                      disabled={!newMenuItem.name || !newMenuItem.price || !newMenuItem.category}
                    >
                      Crear Platillo
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {menuItems.map((item) => (
              <Card key={item.id}>
                <CardContent className="p-4">
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="w-full h-32 object-cover rounded-lg mb-4"
                  />
                  <h4 className="font-semibold">{item.name}</h4>
                  <p className="text-sm text-gray-600 mb-2">{item.description}</p>
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-bold text-green-600">${item.price}</span>
                    <Badge>{item.category}</Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="users" className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-bold">Gestión de Usuarios</h3>
            <Dialog open={showNewUser} onOpenChange={setShowNewUser}>
              <DialogTrigger asChild>
                <Button>
                  <PlusCircle className="w-4 h-4 mr-2" />
                  Nuevo Usuario
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Crear Usuario</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Nombre Completo</label>
                      <Input
                        value={newUser.full_name}
                        onChange={(e) => setNewUser({...newUser, full_name: e.target.value})}
                        placeholder="Juan Pérez"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">Usuario</label>
                      <Input
                        value={newUser.username}
                        onChange={(e) => setNewUser({...newUser, username: e.target.value})}
                        placeholder="juan123"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">Email</label>
                    <Input
                      type="email"
                      value={newUser.email}
                      onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                      placeholder="juan@email.com"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Contraseña</label>
                      <Input
                        type="password"
                        value={newUser.password}
                        onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                        placeholder="••••••••"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">Rol</label>
                      <Select 
                        value={newUser.role} 
                        onValueChange={(value) => setNewUser({...newUser, role: value})}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Administrador</SelectItem>
                          <SelectItem value="mesero">Mesero</SelectItem>
                          <SelectItem value="cocinero">Cocinero</SelectItem>
                          <SelectItem value="cajero">Cajero</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex space-x-3 pt-4">
                    <Button 
                      variant="outline" 
                      onClick={() => setShowNewUser(false)}
                      className="flex-1"
                    >
                      Cancelar
                    </Button>
                    <Button 
                      onClick={createUser}
                      className="flex-1"
                      disabled={!newUser.username || !newUser.email || !newUser.password || !newUser.full_name}
                    >
                      Crear Usuario
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {users.map((user) => (
              <Card key={user.id}>
                <CardContent className="p-4">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h4 className="font-semibold">{user.full_name}</h4>
                      <p className="text-sm text-gray-600">@{user.username}</p>
                      <p className="text-sm text-gray-600">{user.email}</p>
                    </div>
                    <Badge className={user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}>
                      {user.role}
                    </Badge>
                  </div>
                  <div className="flex space-x-2">
                    <Button size="sm" variant="outline" className="flex-1">
                      Editar
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => deleteUser(user.id)}
                      className="flex-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="orders" className="space-y-6">
          <h3 className="text-xl font-bold">Todas las Órdenes</h3>
          <div className="space-y-4">
            {orders.slice(0, 20).map((order) => (
              <Card key={order.id}>
                <CardContent className="p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-semibold">Mesa {order.table_number}</h4>
                      <p className="text-sm text-gray-600">{order.waiter_name}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                      {order.comments && (
                        <p className="text-sm text-gray-600 mt-1">
                          <strong>Comentarios:</strong> {order.comments}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-bold">${order.final_amount || order.total_amount}</p>
                      <Badge className={order.status === 'pagado' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}>
                        {order.status.replace('_', ' ')}
                      </Badge>
                      {order.payment_method && (
                        <p className="text-xs text-gray-500 mt-1">{order.payment_method}</p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="reports" className="space-y-6">
          <h3 className="text-xl font-bold">Reportes de Ventas</h3>
          {salesReport && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Resumen de Ventas</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between">
                      <span>Total de Ventas:</span>
                      <span className="font-bold">${salesReport.total_sales}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Total de Órdenes:</span>
                      <span className="font-bold">{salesReport.total_orders}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Orden Promedio:</span>
                      <span className="font-bold">${salesReport.average_order?.toFixed(2)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
};

// Protected Route Component
const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <UtensilsCrossed className="w-16 h-16 text-gray-400 mx-auto mb-4 animate-pulse" />
          <p className="text-gray-600">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

// Main App Component
function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <Routes>
            <Route path="/login" element={<Login />} />
            
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            
            <Route
              path="/waiter"
              element={
                <ProtectedRoute allowedRoles={['mesero']}>
                  <WaiterDashboard />
                </ProtectedRoute>
              }
            />
            
            <Route
              path="/kitchen"
              element={
                <ProtectedRoute allowedRoles={['cocinero']}>
                  <KitchenDashboard />
                </ProtectedRoute>
              }
            />
            
            <Route
              path="/cashier"
              element={
                <ProtectedRoute allowedRoles={['cajero']}>
                  <CashierDashboard />
                </ProtectedRoute>
              }
            />
            
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Navigate 
                    to={
                      // Redirect based on user role
                      localStorage.getItem('token') ? 
                        (() => {
                          // This is a simplified redirect - in a real app you'd parse the JWT
                          return '/login';
                        })() : '/login'
                    } 
                    replace 
                  />
                </ProtectedRoute>
              }
            />
          </Routes>
          <Toaster />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;