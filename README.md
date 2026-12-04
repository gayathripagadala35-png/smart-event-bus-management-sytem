# Smart Event Bus Management System

## Project Description
A full-stack bus booking application that manages seat availability,
temporary reservations, booking confirmations and cancellations.

## Live Demo
https://smart-event-bus-management-sytem-1.onrender.com

## Features
- User registration and login
- Bus event creation
- Dynamic seat availability
- Temporary seat reservations
- Five-minute reservation expiry
- Booking confirmation and cancellation
- Booking history
- Sold-out booking prevention

## Technologies Used
- Frontend: HTML, CSS, JavaScript
- Backend: Node.js 22, Express.js
- Database: Supabase PostgreSQL
- Authentication: JSON Web Token (JWT)
- Password Hashing: bcryptjs
- Deployment: Render
- Version Control: GitHub

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/gayathripagadala35-png/smart-event-bus-management-sytem.git
cd smart-event-bus-management-sytem
```

### 2. Install dependencies

```bash
npm install
```

### 3. Database setup

Create a new PostgreSQL database using Supabase.
Open the Supabase SQL Editor and execute the contents
of schema.sql.

### 4. Configure environment variables

Create a .env file in the project root.

```env
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_secure_random_secret
```

Generate a secure JWT secret using:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit the .env file or actual credentials to GitHub.

### 5. Start the application

```bash
npm start
```

Open the localhost address corresponding to the port
configured in server.js.

## AI Assistance
ChatGPT was used for planning, code generation, debugging
and deployment guidance.

## Known Limitations
- Comprehensive automated testing is pending.
- Large-scale performance testing is pending.
- Render free hosting may cause initial loading delays.
- Further UI improvements are possible.

## Future Enhancements
- Admin dashboard
- Online payment integration
- Email booking notifications
- Advanced bus search and filtering
