# ParkNear – Smart Side-Lane Parking Finder

## 1. Selected problem statement

In Nagpur’s busy commercial neighbourhoods, drivers may park on main roads while nearby legal spaces go unnoticed. A driver needs to know where parking is allowed, how many spaces staff last counted, and how recent that information is.

## 2. GitHub repository URL

https://github.com/Thrivanesh/ParkNear

## 3. Demo video URL

[Add the accessible video URL]

## 4. Live demo URL

https://parknear-demo.onrender.com

## 5. Project explanation

ParkNear lets drivers search by area, vehicle type and price, compare side lanes on a map and check the source and age of the latest count. An attendant records vehicle entries and exits for assigned locations. Each operation updates the count and creates an audit record in one database transaction. Drivers can flag errors for review without changing the count.

An administrator records site authorization evidence, assigns staff and reviews photographs. A separate demonstration database lets judges try the process with six sample locations around Sitabuldi, Dharampeth and Sadar. The same workflow in real mode restricts public listings and vehicle entry to active, approved sites.

In demo mode, staff can display a single-use QR for entry or exit. A signed-in driver scans and confirms it to open a virtual barrier, update the available count and view an estimated parking charge. Hardware and payments are outside this simulation.

The optional search timer runs until a self-reported arrival or a simulated QR entry. Staff can record before-and-after field observations and export aggregated operational data for evaluation.

## 6. Additional notes

The sample locations and availability are simulated. Every sample image is representative. No municipal approval, guaranteed space, reservation or measured congestion reduction is claimed. A real pilot requires authorized locations, validated photographs and field measurements. The hosted demo may take time to wake up. It restores the original six sample sites at startup. New accounts, parking visits and uploaded photos reset after sleep or restart. Use fictional details only. Judges can also follow [the local setup guide](START_HERE.md) and review [the test report](FINAL_TEST_REPORT.md). The video link is pending publication.
