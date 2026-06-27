require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const connectDB = require('./config/db');

const app = express();
connectDB();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/menu',         require('./routes/menuRoutes'));
app.use('/api/orders',       require('./routes/orderRoutes'));
app.use('/api/coupons',      require('./routes/couponRoutes'));
app.use('/api/reviews',      require('./routes/reviewRoutes'));
app.use('/api/reservations', require('./routes/reservationRoutes'));
app.use('/api/loyalty',      require('./routes/loyaltyRoutes'));
app.get('/api/health', (req,res)=>res.json({status:'OK'}));

// Schedule daily report at 11 PM
function scheduleDailyReport(){
  const next=new Date(); next.setHours(23,0,0,0);
  if(new Date()>=next) next.setDate(next.getDate()+1);
  setTimeout(async()=>{
    try{
      const {sendDailySalesReport}=require('./config/email');
      const Order=require('./models/Order');
      const s=new Date();s.setHours(0,0,0,0);
      const e=new Date();e.setHours(23,59,59,999);
      const orders=await Order.find({createdAt:{$gte:s,$lte:e}});
      const del=orders.filter(o=>o.status==='delivered');
      const rev=del.reduce((sum,o)=>sum+o.total,0);
      const imap={};del.forEach(o=>o.items.forEach(i=>{imap[i.name]=(imap[i.name]||0)+i.qty;}));
      await sendDailySalesReport({total:orders.length,delivered:del.length,cancelled:orders.filter(o=>o.status==='cancelled').length,revenue:rev,topItems:Object.entries(imap).sort((a,b)=>b[1]-a[1]).slice(0,5)});
    }catch(e){console.error('[Report]',e.message);}
  },next-new Date());
}
scheduleDailyReport();

app.get('*',(req,res)=>{
  if(req.path.startsWith('/api'))return res.status(404).json({message:'Not found'});
  res.sendFile(path.join(__dirname,'..','public','index.html'));
});
const PORT=process.env.PORT||5000;
app.listen(PORT,()=>console.log(`Kabir's Restaurant on http://localhost:${PORT}`));
