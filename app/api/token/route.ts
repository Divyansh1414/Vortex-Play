import { NextResponse } from "next/server"
import jwt from "jsonwebtoken"

export async function GET() {
  const secret = process.env.JWT_SECRET || "dev_only_secret_change_me"

  const token = jwt.sign(
    {
      user_id: `user_${Math.random().toString(36).slice(2)}`,
      email: "dev@local",
      role: "dev",
    },
    secret,
    { algorithm: "HS256", expiresIn: "1h" }
  )

  return NextResponse.json({ token })
}
