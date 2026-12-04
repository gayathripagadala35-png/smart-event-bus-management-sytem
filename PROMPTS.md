# AI Usage and Development Documentation

## AI Tool Used
ChatGPT

## Main Tasks Assisted by AI
- Project planning and architecture
- Frontend and backend code generation
- PostgreSQL database schema design
- User authentication using JWT
- Seat reservation and booking logic
- Debugging and deployment guidance

## Problems Encountered and Corrections

### 1. Create Event Button Error
The initial frontend implementation used createEvent(),
which conflicted with the browser's built-in method.

I inspected the browser console and network requests.
With ChatGPT's guidance, I corrected the function and
button handler, committed the changes and redeployed.

### 2. Server Configuration Error
The application displayed a server error after deployment.

I configured DATABASE_URL and JWT_SECRET in Render
and retested the application.

## Manual Testing
- User registration and login
- Bus event creation
- Seat reservation
- Booking confirmation
- Booking cancellation
- Sold-out seat availability
- Mobile and desktop accessibility

## My Contribution
I configured GitHub, Supabase and Render, implemented
the suggested corrections, managed commits and manually
tested the application.

## Limitations
Comprehensive automated testing, performance testing
and a full security audit are not completed.
