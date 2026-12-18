function updateUtcCountdown() {
    const timer = document.getElementById("utcTimer");

    if (!timer) {
        console.error("utcTimer element not found.");
        return;
    }

    const now = new Date();

    const nextReset = new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1
    ));

    const difference = nextReset.getTime() - now.getTime();

    const hours = Math.floor(difference / 3600000);
    const minutes = Math.floor((difference % 3600000) / 60000);
    const seconds = Math.floor((difference % 60000) / 1000);

    timer.textContent =
        String(hours).padStart(2, "0") + ":" +
        String(minutes).padStart(2, "0") + ":" +
        String(seconds).padStart(2, "0");
}

updateUtcCountdown();
setInterval(updateUtcCountdown, 1000);