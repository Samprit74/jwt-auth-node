# JWT Authentication with 2FA in Node.js

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=JSONwebTokens&logoColor=white)
![2FA](https://img.shields.io/badge/2FA-TOTP-blue?style=for-the-badge)

---

## Description

This project is a REST API for user **authentication and authorization** using **JWT tokens** with optional **Two-Factor Authentication (2FA)**.  
It uses **Node.js**, **Express**, and **NeDB** as a lightweight local database.

---

## Features

- ✅ User Registration with hashed passwords  
- ✅ Login with JWT access and refresh tokens  
- ✅ Optional 2FA using TOTP (Google Authenticator / Microsoft Authenticator)  
- ✅ Temporary token workflow for 2FA login  
- ✅ Refresh token support  
- ✅ Role-based authorization (admin, moderator, member)  
- ✅ Logout invalidates tokens  

---

## Tech Stack

- Node.js  
- Express  
- NeDB (`nedb-promises`)  
- bcryptjs  
- jsonwebtoken  
- otplib  
- qrcode  
- NodeCache (temporary 2FA token storage)  

---

## API Endpoints

### Public

- **Register:** `POST /api/auth/register`  
- **Login:** `POST /api/auth/login`  
- **2FA Login:** `POST /api/auth/login/2fa`  

### Protected (Require `Authorization: <accessToken>`)

- **Generate 2FA QR code:** `GET /api/auth/2fa/generate`  
- **Validate 2FA:** `POST /api/auth/2fa/validate`  
- **Refresh Token:** `POST /api/auth/refresh-token`  
- **Logout:** `GET /api/auth/logout`  
- **Get Current User:** `GET /api/user/current`  

### Role-based Routes

- **Admin-only:** `GET /api/admin`  
- **Admin & Moderator:** `GET /api/moderator`  

---

## Notes

- Use **Google Authenticator** or **Microsoft Authenticator** for 2FA.  
- Access tokens must be sent in the `Authorization` header.  
- Temporary 2FA tokens are valid only for **5 minutes** by default.  
- Local database files (`Users.db`, `userInvalidTokens.db`, `userRefreshTokens.db`) are auto-created.  

---
