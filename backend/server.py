from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta, timezone
from passlib.context import CryptContext
from jose import JWTError, jwt
import os
import logging
import uuid
from pathlib import Path
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440  # 24 hours

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# WebSocket manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def send_personal_message(self, message: str, websocket: WebSocket):
        await websocket.send_text(message)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except:
                pass

manager = ConnectionManager()

# Create the main app
app = FastAPI(title="TacoPOS API", version="1.0.0")
api_router = APIRouter(prefix="/api")

# Models
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    email: str
    full_name: str
    role: str  # admin, mesero, cocinero, cajero
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserCreate(BaseModel):
    username: str
    email: str
    full_name: str
    password: str
    role: str

class UserLogin(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: User

class MenuItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: Optional[str] = None
    price: float
    category: str
    image_url: Optional[str] = None
    is_available: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MenuItemCreate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float
    category: str
    image_url: Optional[str] = None

class OrderItem(BaseModel):
    menu_item_id: str
    menu_item_name: str
    quantity: int
    unit_price: float
    total_price: float
    comments: Optional[str] = None  # Para comentarios especiales

class Order(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    table_number: int
    waiter_id: str
    waiter_name: str
    items: List[OrderItem]
    total_amount: float
    status: str = "pendiente"  # pendiente, en_preparacion, listo, entregado, pagado, cancelado
    payment_method: Optional[str] = None
    tip_amount: float = 0.0
    final_amount: Optional[float] = None
    comments: Optional[str] = None  # Comentarios generales de la orden
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class OrderCreate(BaseModel):
    table_number: int
    items: List[OrderItem]
    comments: Optional[str] = None

class OrderUpdate(BaseModel):
    status: str

class PaymentCreate(BaseModel):
    payment_method: str
    tip_amount: float = 0.0

# Helper functions
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    user = await db.users.find_one({"username": username})
    if user is None:
        raise credentials_exception
    return User(**user)

def prepare_for_mongo(data):
    if isinstance(data, dict):
        for key, value in data.items():
            if isinstance(value, datetime):
                data[key] = value.isoformat()
    return data

# Initialize data
async def init_sample_data():
    # Check if users exist
    users_count = await db.users.count_documents({})
    if users_count == 0:
        # Create sample users
        sample_users = [
            {
                "id": str(uuid.uuid4()),
                "username": "admin",
                "email": "admin@tacopos.com",
                "full_name": "Administrador",
                "password": get_password_hash("admin123"),
                "role": "admin",
                "is_active": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "username": "mesero1",
                "email": "mesero@tacopos.com",
                "full_name": "Juan Mesero",
                "password": get_password_hash("mesero123"),
                "role": "mesero",
                "is_active": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "username": "cocinero1",
                "email": "cocinero@tacopos.com",
                "full_name": "María Cocinera",
                "password": get_password_hash("cocina123"),
                "role": "cocinero",
                "is_active": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "username": "cajero1",
                "email": "cajero@tacopos.com",
                "full_name": "Carlos Cajero",
                "password": get_password_hash("caja123"),
                "role": "cajero",
                "is_active": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
        ]
        await db.users.insert_many(sample_users)
        print("✅ Usuarios de ejemplo creados")

    # Check if menu items exist
    menu_count = await db.menu_items.count_documents({})
    if menu_count == 0:
        # Create sample menu
        sample_menu = [
            {
                "id": str(uuid.uuid4()),
                "name": "Tacos al Pastor",
                "description": "Tacos con carne al pastor, piña, cebolla y cilantro",
                "price": 15.0,
                "category": "Tacos",
                "image_url": "https://images.unsplash.com/photo-1565299624946-b28f40a0ca4b?w=400",
                "is_available": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Tacos de Asada",
                "description": "Tacos con carne asada, cebolla, cilantro y limón",
                "price": 18.0,
                "category": "Tacos",
                "image_url": "https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=400",
                "is_available": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Quesadillas de Queso",
                "description": "Quesadillas con queso Oaxaca derretido",
                "price": 25.0,
                "category": "Quesadillas",
                "image_url": "https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=400",
                "is_available": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Quesadillas con Pastor",
                "description": "Quesadillas con queso y carne al pastor",
                "price": 35.0,
                "category": "Quesadillas",
                "image_url": "https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?w=400",
                "is_available": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Coca Cola",
                "description": "Refresco Coca Cola 355ml",
                "price": 20.0,
                "category": "Bebidas",
                "image_url": "https://images.unsplash.com/photo-1554866585-cd94860890b7?w=400",
                "is_available": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            },
            {
                "id": str(uuid.uuid4()),
                "name": "Agua de Horchata",
                "description": "Agua fresca de horchata tradicional",
                "price": 25.0,
                "category": "Bebidas",
                "image_url": "https://images.unsplash.com/photo-1544145945-f90425340c7e?w=400",
                "is_available": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
        ]
        await db.menu_items.insert_many(sample_menu)
        print("✅ Menú de ejemplo creado")

# API Routes
@api_router.post("/auth/register", response_model=User)
async def register(user_data: UserCreate):
    # Check if user exists
    existing_user = await db.users.find_one({"username": user_data.username})
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    existing_email = await db.users.find_one({"email": user_data.email})
    if existing_email:
        raise HTTPException(status_code=400, detail="Email already exists")
    
    # Create user
    user_dict = user_data.dict()
    user_dict["password"] = get_password_hash(user_data.password)
    user_obj = User(**{k: v for k, v in user_dict.items() if k != "password"})
    
    user_data_mongo = prepare_for_mongo(user_dict)
    await db.users.insert_one(user_data_mongo)
    return user_obj

@api_router.post("/auth/login", response_model=Token)
async def login(user_credentials: UserLogin):
    user = await db.users.find_one({"username": user_credentials.username})
    if not user or not verify_password(user_credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=400, detail="Inactive user")
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user["username"]}, expires_delta=access_token_expires
    )
    
    user_obj = User(**user)
    return Token(access_token=access_token, token_type="bearer", user=user_obj)

@api_router.get("/auth/me", response_model=User)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return current_user

# Users Management (Admin only)
@api_router.get("/users", response_model=List[User])
async def get_users(current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can view users")
    
    users = await db.users.find({}).to_list(length=None)
    return [User(**user) for user in users]

@api_router.put("/users/{user_id}", response_model=User)
async def update_user(user_id: str, user_data: UserCreate, current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can update users")
    
    # Check if username/email already exists (excluding current user)
    existing_user = await db.users.find_one({"username": user_data.username, "id": {"$ne": user_id}})
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    existing_email = await db.users.find_one({"email": user_data.email, "id": {"$ne": user_id}})
    if existing_email:
        raise HTTPException(status_code=400, detail="Email already exists")
    
    # Update user
    user_dict = user_data.dict()
    if user_data.password:  # Only hash password if provided
        user_dict["password"] = get_password_hash(user_data.password)
    else:
        user_dict.pop("password", None)  # Remove password field if empty
    
    user_dict["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    result = await db.users.update_one({"id": user_id}, {"$set": user_dict})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    updated_user = await db.users.find_one({"id": user_id})
    return User(**updated_user)

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can delete users")
    
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
    
    result = await db.users.update_one({"id": user_id}, {"$set": {"is_active": False}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"message": "User deleted successfully"}

# Menu Items
@api_router.get("/menu", response_model=List[MenuItem])
async def get_menu_items():
    items = await db.menu_items.find({"is_available": True}).to_list(length=None)
    return [MenuItem(**item) for item in items]

@api_router.post("/menu", response_model=MenuItem)
async def create_menu_item(item_data: MenuItemCreate, current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can create menu items")
    
    item_dict = item_data.dict()
    item_obj = MenuItem(**item_dict)
    item_data_mongo = prepare_for_mongo(item_obj.dict())
    await db.menu_items.insert_one(item_data_mongo)
    return item_obj

@api_router.put("/menu/{item_id}", response_model=MenuItem)
async def update_menu_item(item_id: str, item_data: MenuItemCreate, current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can update menu items")
    
    item_dict = item_data.dict()
    item_dict["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = await db.menu_items.update_one({"id": item_id}, {"$set": item_dict})
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Menu item not found")
    
    updated_item = await db.menu_items.find_one({"id": item_id})
    return MenuItem(**updated_item)

@api_router.delete("/menu/{item_id}")
async def delete_menu_item(item_id: str, current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can delete menu items")
    
    result = await db.menu_items.update_one({"id": item_id}, {"$set": {"is_available": False}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Menu item not found")
    return {"message": "Menu item deleted successfully"}

# Orders
@api_router.post("/orders", response_model=Order)
async def create_order(order_data: OrderCreate, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["mesero", "admin"]:
        raise HTTPException(status_code=403, detail="Only waiters can create orders")
    
    # Calculate total
    total_amount = sum(item.total_price for item in order_data.items)
    
    order_dict = order_data.dict()
    order_dict.update({
        "waiter_id": current_user.id,
        "waiter_name": current_user.full_name,
        "total_amount": total_amount,
        "status": "pendiente"
    })
    
    order_obj = Order(**order_dict)
    order_data_mongo = prepare_for_mongo(order_obj.dict())
    await db.orders.insert_one(order_data_mongo)
    
    # Broadcast to kitchen
    order_dict_for_ws = prepare_for_mongo(order_obj.dict())
    await manager.broadcast(json.dumps({
        "type": "new_order",
        "order": order_dict_for_ws
    }))
    
    return order_obj

@api_router.get("/orders", response_model=List[Order])
async def get_orders(status: Optional[str] = None, current_user: User = Depends(get_current_user)):
    query = {}
    
    if status:
        query["status"] = status
    
    # Filter based on role
    if current_user.role == "mesero":
        query["waiter_id"] = current_user.id
    elif current_user.role == "cocinero":
        query["status"] = {"$in": ["pendiente", "en_preparacion", "listo"]}
    elif current_user.role == "cajero":
        query["status"] = {"$in": ["listo", "pagado"]}
    
    orders = await db.orders.find(query).sort("created_at", -1).to_list(length=None)
    return [Order(**order) for order in orders]

@api_router.put("/orders/{order_id}/status", response_model=Order)
async def update_order_status(order_id: str, status_data: OrderUpdate, current_user: User = Depends(get_current_user)):
    # Allow different roles to update specific statuses
    allowed_updates = {
        "cocinero": ["en_preparacion", "listo"],
        "mesero": ["entregado"],  # Meseros can mark orders as delivered
        "cajero": ["pagado"],
        "admin": ["pendiente", "en_preparacion", "listo", "entregado", "pagado", "cancelado"]
    }
    
    if current_user.role not in allowed_updates:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    if status_data.status not in allowed_updates[current_user.role]:
        raise HTTPException(
            status_code=403, 
            detail=f"Role {current_user.role} cannot set status to {status_data.status}"
        )
    
    update_data = {
        "status": status_data.status,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    result = await db.orders.update_one({"id": order_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    
    updated_order = await db.orders.find_one({"id": order_id})
    order_obj = Order(**updated_order)
    
    # Broadcast status change
    order_dict_for_ws = prepare_for_mongo(order_obj.dict())
    await manager.broadcast(json.dumps({
        "type": "order_status_updated",
        "order": order_dict_for_ws
    }))
    
    return order_obj

@api_router.post("/orders/{order_id}/payment", response_model=Order)
async def process_payment(order_id: str, payment_data: PaymentCreate, current_user: User = Depends(get_current_user)):
    if current_user.role not in ["cajero", "admin"]:
        raise HTTPException(status_code=403, detail="Only cashiers can process payments")
    
    # Get order
    order = await db.orders.find_one({"id": order_id})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    if order["status"] != "listo":
        raise HTTPException(status_code=400, detail="Order is not ready for payment")
    
    # Update order
    final_amount = order["total_amount"] + payment_data.tip_amount
    update_data = {
        "status": "pagado",
        "payment_method": payment_data.payment_method,
        "tip_amount": payment_data.tip_amount,
        "final_amount": final_amount,
        "paid_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.orders.update_one({"id": order_id}, {"$set": update_data})
    updated_order = await db.orders.find_one({"id": order_id})
    
    return Order(**updated_order)

# Reports
@api_router.get("/reports/sales")
async def get_sales_report(start_date: Optional[str] = None, end_date: Optional[str] = None, current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can view reports")
    
    query = {"status": "pagado"}
    
    if start_date and end_date:
        query["created_at"] = {
            "$gte": start_date,
            "$lte": end_date
        }
    
    orders = await db.orders.find(query).to_list(length=None)
    
    total_sales = sum(order.get("final_amount", order.get("total_amount", 0)) for order in orders)
    total_orders = len(orders)
    avg_order = total_sales / total_orders if total_orders > 0 else 0
    
    return {
        "total_sales": total_sales,
        "total_orders": total_orders,
        "average_order": avg_order,
        "orders": [Order(**order) for order in orders]
    }

# WebSocket endpoint
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

# Include router
app.include_router(api_router)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Events
@app.on_event("startup")
async def startup_event():
    await init_sample_data()

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)