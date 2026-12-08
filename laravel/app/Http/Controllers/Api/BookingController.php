<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Venue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class BookingController extends Controller
{
    private const SLOTS = [
        '08:00 - 09:00',
        '09:00 - 10:00',
        '10:00 - 11:00',
        '14:00 - 15:00',
        '15:00 - 16:00',
        '16:00 - 17:00',
        '19:00 - 20:00',
        '20:00 - 21:00',
    ];

    public function index(Request $request): JsonResponse
    {
        $query = Booking::query()->with('venue');
        if ($request->user()->role === 'pemilik') {
            $query->whereHas('venue', fn ($venueQuery) => $venueQuery
                ->whereNull('owner_id')
                ->orWhere('owner_id', $request->user()->id));
        } else {
            $query->where('user_id', $request->user()->id);
        }

        return response()->json(['data' => $query->latest()->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->role === 'pemain', 403);
        $validated = $request->validate([
            'venue_id' => ['required', 'integer', 'exists:venues,id'],
            'player_name' => ['required', 'string', 'max:120'],
            'player_phone' => ['required', 'string', 'max:32'],
            'booking_date' => ['required', 'date', 'after_or_equal:today'],
            'slots' => ['required', 'array', 'min:1', 'max:8'],
            'slots.*' => ['required', 'string', Rule::in(self::SLOTS), 'distinct'],
        ]);

        $booking = DB::transaction(function () use ($request, $validated): Booking {
            $venue = Venue::query()->lockForUpdate()->findOrFail($validated['venue_id']);
            $occupiedSlots = Booking::query()
                ->where('venue_id', $venue->id)
                ->whereDate('booking_date', $validated['booking_date'])
                ->whereIn('status', ['pending', 'confirmed'])
                ->get(['slots'])
                ->flatMap(fn (Booking $booking): array => $booking->slots ?? [])
                ->unique()
                ->values()
                ->all();
            $conflicts = array_values(array_intersect($validated['slots'], $occupiedSlots));

            if ($conflicts !== []) {
                throw ValidationException::withMessages([
                    'slots' => 'Slot berikut sudah terisi: '.implode(', ', $conflicts).'. Silakan pilih slot lain.',
                ]);
            }

            $totalSlots = count($validated['slots']);

            return Booking::create([
                'user_id' => $request->user()->id,
                'venue_id' => $venue->id,
                'venue_name' => $venue->name,
                'venue_location' => $venue->location,
                'sport' => $venue->sport,
                'player_name' => $validated['player_name'],
                'player_phone' => $validated['player_phone'],
                'booking_date' => $validated['booking_date'],
                'slots' => $validated['slots'],
                'total_slots' => $totalSlots,
                'price_per_hour' => $venue->price,
                'total_price' => $venue->price * $totalSlots,
                'status' => 'pending',
                'payment_method' => 'Bayar di Tempat (COD)',
            ]);
        });

        return response()->json(['data' => $booking], 201);
    }

    public function show(Request $request, Booking $booking): JsonResponse
    {
        $this->ensureCanView($booking, $request);

        return response()->json(['data' => $booking->load('venue')]);
    }

    public function update(Request $request, Booking $booking): JsonResponse
    {
        $this->ensureOwnerCanManage($booking, $request);
        $validated = $request->validate([
            'status' => ['required', Rule::in(['pending', 'confirmed', 'rejected', 'completed'])],
        ]);
        $booking->update($validated);

        return response()->json(['data' => $booking]);
    }

    public function destroy(Request $request, Booking $booking): JsonResponse
    {
        if ($request->user()->role === 'pemilik') {
            $this->ensureOwnerCanManage($booking, $request);
        } elseif ($booking->user_id !== $request->user()->id) {
            abort(403);
        }

        $booking->delete();

        return response()->json(['message' => 'Booking berhasil dihapus.']);
    }

    private function ensureCanView(Booking $booking, Request $request): void
    {
        if ($request->user()->role === 'pemilik') {
            $this->ensureOwnerCanManage($booking, $request);

            return;
        }

        abort_if($booking->user_id !== $request->user()->id, 403);
    }

    private function ensureOwnerCanManage(Booking $booking, Request $request): void
    {
        abort_if($request->user()->role !== 'pemilik', 403);
        abort_if(
            $booking->venue === null
                || ($booking->venue->owner_id !== null
                    && $booking->venue->owner_id !== $request->user()->id),
            403,
        );
    }
}
