KISAN DOST - FULL STACK PROJECT
================================

1) MySQL Workbench open karein. File > Open SQL Script se backend/database.sql open karke lightning icon se execute karein.
2) backend folder ko VS Code mein open karein.
3) .env.example ki copy bana kar uska naam .env rakhein. DB_PASSWORD mein apna MySQL root password likhein. Agar root password blank hai to value blank chhor dein. JWT_SECRET ko apni random secret string se replace karein.
4) VS Code terminal mein backend folder ke andar ye commands chalayein:
   npm install
   npm start
5) Browser mein http://localhost:5000 open karein. Website ko Live Server se nahi, isi localhost URL se open karein.
6) Pehle Create account se account banayein, phir login karein. Login ke baad protected forms data MySQL mein save karenge.
7) Connection test: http://localhost:5000/api/health

IMPORTANT:
- Ye local university demo project hai. Public internet par deploy karne se pehle security hardening, HTTPS, validation, rate limiting, backups aur secret management zaroor karein.
- Password bcrypt hash ki form mein save hota hai; plain text nahi.
- Existing frontend design files preserved hain. Registration/login aur Crops, Mandi, Transport, Storage, Reports, Profile form submissions API ke zariye save hoti hain.
- Weather/Crop Doctor ki live external data/AI integration is package mein shamil nahi; un pages ka existing informational UI filhal preserved hai.
- Profile form currently submitted as a profile record; account details table auto-update nahi hoti.
