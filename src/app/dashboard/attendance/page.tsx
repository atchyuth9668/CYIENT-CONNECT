'use client'

import { useState, useEffect } from 'react'
import { checkInTrainer, checkOutTrainer, getTodayTrainerAttendance, getSchool } from '@/actions/attendance'
import { getCurrentUser } from '@/lib/auth'
import { checkGeofence } from '@/lib/geofence'
import { Clock, AlertCircle, CheckCircle, Loader2, Smartphone, MapPin } from 'lucide-react'

interface Position {
  latitude: number
  longitude: number
  accuracy?: number
}

export default function TrainerAttendancePage() {
  const [profile, setProfile] = useState<any>(null)
  const [school, setSchool] = useState<any>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const [geolocationError, setGeolocationError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ text: '', type: 'info' as 'info' | 'success' | 'error' })
  const [todayAttendance, setTodayAttendance] = useState<any>(null)
  const [checkingIn, setCheckingIn] = useState(false)

  useEffect(() => {
    loadProfile()
  }, [])

  async function loadProfile() {
    const p = await getCurrentUser()
    setProfile(p)
    if (p?.school_id) {
      const { data } = await getSchool(p.school_id)
      setSchool(data)
    }
  }

  function getLocation(): Promise<Position> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser'))
        return
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          })
        },
        (err) => {
          reject(err)
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      )
    })
  }

  async function handleCheckIn() {
    if (!position || !profile) return
    setLoading(true)
    setCheckingIn(true)

    try {
      const result = await checkInTrainer(
        school?.id || '',
        profile.id,
        profile.role,
        position.latitude,
        position.longitude,
        position.accuracy
      )

      if (result.success) {
        setMessage({
          text: 'Check-in successful!',
          type: 'success',
        })
        setTodayAttendance(result)
      } else {
        setMessage({
          text: result.error || 'Check-in failed',
          type: 'error',
        })
      }
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' })
    } finally {
      setLoading(false)
      setCheckingIn(false)
    }
  }

  async function handleGetLocation() {
    setGeolocationError(null)
    try {
      const pos = await getLocation()
      setPosition(pos)
    } catch (err: any) {
      setGeolocationError(err.message)
    }
  }

  if (!profile) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    )
  }

  const isCheckedIn = !!todayAttendance

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Trainer Attendance</h1>
        <p className="text-gray-600">Check in to your school using geofencing</p>
      </div>

      {message.text && (
        <div
          className={`p-4 rounded-lg flex items-center gap-3 ${
            message.type === 'success'
              ? 'bg-green-50 border border-green-200 text-green-700'
              : message.type === 'error'
                ? 'bg-red-50 border border-red-200 text-red-700'
                : 'bg-blue-50 border border-blue-200 text-blue-700'
          }`}
        >
          {message.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{message.text}</span>
        </div>
      )}

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Location & Geofence</h2>

        <div className="space-y-4">
          <button
            onClick={handleGetLocation}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-60"
          >
            <MapPin className="w-5 h-5" />
            {loading ? 'Detecting location...' : 'Detect My Location'}
          </button>
        </div>

        {position && (
          <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-100">
            <div className="flex items-center gap-2 text-sm">
              <Smartphone className="w-4 h-4 text-gray-500" />
              <span className="text-gray-600">
                Lat: {position.latitude.toFixed(6)}, Lng: {position.longitude.toFixed(6)}
              </span>
            </div>
            {position.accuracy && (
              <div className="text-xs text-gray-500 mt-1">
                Accuracy: ±{position.accuracy.toFixed(0)}m
              </div>
            )}
          </div>
        )}

        {geolocationError && (
          <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {geolocationError}
            <p className="mt-1 text-xs text-red-600">
              Please enable GPS/location permissions to check in.
            </p>
          </div>
        )}
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Check-in</h2>

        {!position || geolocationError ? (
          <button
            onClick={handleGetLocation}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gray-200 text-gray-500 rounded-lg font-medium cursor-not-allowed"
          >
            <Clock className="w-5 h-5" />
            Enable location to check in
          </button>
        ) : isCheckedIn ? (
          <button
            onClick={() => checkOutTrainer(todayAttendance.id)}
            disabled={checkingIn}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 disabled:opacity-60 transition-colors"
          >
            {checkingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : <Clock className="w-5 h-5" />}
            Check Out
          </button>
        ) : (
          <button
            onClick={handleCheckIn}
            disabled={loading || checkingIn}
            className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors ${
              loading || checkingIn
                ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {checkingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : <Clock className="w-5 h-5" />}
            Check In
          </button>
        )}
      </div>
    </div>
  )
}
