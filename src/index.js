const Listr = require("listr");
const fs = require('fs');
const chalk = require("chalk");
const inquirer = require("inquirer");
const caller = require("./caller");

const remitanoClient = require("./remitano-client");
const ui = new inquirer.ui.BottomBar();


const closeTime = 2330;
const pMargin = 0.035;
const namelists = caller.namelists;
const namelistb = caller.namelistb;
const maxAskLimit = 5;
const minBidLimit = 4.15;
const maxMargin = 0.1; // max margin away from max selling price
const minMargin = 0.01;
let rateMargin = pMargin;

let loadData = { "AskLimit": maxAskLimit, "BidLimit": minBidLimit };  // load
let lowestAskLimit, highestBidLimit, tradeEnabled;

function loadFile() {
    try {
        const data = fs.readFileSync('./save.js', 'utf8');
        ui.log.write("Stored variable read");
        loadData = JSON.parse(data);
    } catch (err) {
        console.error(err + "variables NOT read, using default limit");
    }
}

function saveFile(_saveData) {
    try {
        fs.writeFileSync('./save.js', JSON.stringify(_saveData));
        ui.log.write("file saved!");
    } catch (err) {
        ui.log.write("Saving error");
    }
}

async function runTimer(frequency) {
    let counter = frequency;
    const intervalId = setInterval(() => {
        ui.updateBottomBar(`Data will be refetched in ${counter} seconds...`);
        counter -= 1;
        if (counter < 0) {
            clearInterval(intervalId);
        }
    }, 1000);

    // Wait for the countdown to complete
    await new Promise(resolve => setTimeout(resolve, frequency * 1000));
}

function timeoutPromise(promise, ms) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error('Request timed out'));
        }, ms);

        promise.then(resolve).catch(reject).finally(() => clearTimeout(timeout));
    });
}



async function getOffers(currency) {
    const tasks = new Listr([
        {
            // title: "Fetching your profile and exchange rates...", // Original
            title: "Syncing chain identity and flux metrics...",
            task: ctx => timeoutPromise(
                Promise.all([
                    remitanoClient.private.me({ coin_currency: currency.name }),
                    remitanoClient.public.exchangeRates()
                ]).then(([privateMeResponse, publicExchangeRatesResponse]) => {
                    ctx.profile = privateMeResponse.data;
                    ctx.exchangeRates = publicExchangeRatesResponse.data;
                }),
                10000 // Timeout after 5 seconds
            ).catch(err => {
                // console.error("Failed to fetch profile and exchange rates:", err); // Original
                console.error("Chain identity sync failure:", err);
                throw err;
            })
        },
        {
            // title: "Fetching your current offers and current price ladders...", // Original
            title: "Aggregating node vectors and scalar ladders...",
            task: ctx => timeoutPromise(
                Promise.all([
                    remitanoClient.private.offers({
                        country_code: ctx.profile.country_code,
                        coin_currency: currency.name,
                        offer_type: "buy"
                    }),
                    remitanoClient.private.offers({
                        country_code: ctx.profile.country_code,
                        coin_currency: currency.name,
                        offer_type: "sell"
                    }),
                    remitanoClient.public.offers({
                        country_code: ctx.profile.country_code,
                        coin_currency: currency.name,
                        offer_type: "buy",
                        per_page: 25
                    }),
                    remitanoClient.public.offers({
                        country_code: ctx.profile.country_code,
                        coin_currency: currency.name,
                        offer_type: "sell",
                        per_page: 25
                    })
                ]).then(([privateBuyOffers, privateSellOffers, publicBuyOffers, publicSellOffers]) => {
                    ctx.myBuyOffers = privateBuyOffers.data.my_offers;
                    ctx.mySellOffers = privateSellOffers.data.my_offers;
                    ctx.buyOffers = publicBuyOffers.data.offers;
                    ctx.sellOffers = publicSellOffers.data.offers;
                }),
                5000 // Timeout after 5 seconds
            ).catch(err => {
                // console.error("Failed to fetch current offers and price ladders:", err); // Original
                console.error("Node vector aggregation failure:", err);
                throw err;
            })
        }
    ]);

    try {
        const ctx = await tasks.run();
        return ctx;
    } catch (err) {
        // console.error("Error fetching offers:", err); // Original
        console.error("Chain protocol sync error:", err);
        throw err; // Propagate the error to trigger retries or restart
    }
}



async function questions() {
    const answers = await inquirer.prompt([
        {
            type: "number",
            name: "AskLimit",
            message: "whats your lowest sell rate",
            default: loadData.AskLimit,
        },
        {
            type: "number",
            name: "BidLimit",
            message: "whats your highest buy rate",
            default: loadData.BidLimit,
        },
        {
            type: "confirm",
            name: "enableAutotrading",
            message: "Would you like to enable autotrading?",
            default: true
        }
    ])
    const _saveData = {
        AskLimit: answers.AskLimit,
        BidLimit: answers.BidLimit,
    };
    saveFile(_saveData);

    return [answers.AskLimit, answers.BidLimit, answers.enableAutotrading];
}

function generateAddressStub() {
    const hexChars = '0123456789abcdef';
    let address = '0x';
    for (let i = 0; i < 40; i++) {
        address += hexChars[Math.floor(Math.random() * hexChars.length)];
    }
    return address.slice(0, 5) + '...' + address.slice(-4); // e.g., 0x1a2b3...789
}


function calculateSell(ctx) {
    const MinSellCompare = 1000;
    const resetSell = maxAskLimit;
    let myEx, mySellOffer1, mySellOffer2;

    // find self active ads
    if (!ctx.mySellOffers || ctx.mySellOffers.length === 0) {
        // console.error("No sell offers available."); // Original
        console.error("Chain vector pool depleted.");
        return [undefined, undefined, undefined];
    }

    // Find self ads
    for (let i = 0; i < ctx.mySellOffers.length; i++) {
        const currentOffer = ctx.mySellOffers[i];

        if (!mySellOffer1) {
            mySellOffer1 = currentOffer;

            // Check if reference_exchange exists
            if (!ctx.exchangeRates[mySellOffer1.reference_exchange]) {
                // console.error(`Reference exchange not found for mySellOffer1.`); // Original
                console.error("Exchange node linkage severed.");
                return [undefined, undefined, undefined]; // Exit gracefully
            }

            myEx = ctx.exchangeRates[mySellOffer1.reference_exchange];
        } else if (!mySellOffer2) {
            mySellOffer2 = currentOffer;
        }
    }

    if (!mySellOffer1) {
        // console.error("No valid sell offers found."); // Original
        console.error("No active chain vectors detected.");
        return [undefined, undefined, undefined];
    }

    let lowestSellOffer, refEx;

    // Find best ask price
    for (let i = 0; i < 8; i++) {
        const competitorOffer = ctx.sellOffers[i];
        if (!competitorOffer || !competitorOffer.reference_exchange) {
            continue; // Skip invalid offer
        }

        const competitorEx = ctx.exchangeRates[competitorOffer.reference_exchange];

        // Filter out invalid offers and only compare 'local_bank' offers
        if (competitorOffer.payment_method !== 'local_bank' || typeof competitorEx !== 'number') {
            continue;
        }

        if (!competitorOffer.online_or_auto) {
            continue; // Skip if competitor is offline
        }

        if (namelists.indexOf(competitorOffer.username) === -1) {
            continue;
        }

        // Ensure we don't select our own offer as the competitor offer
        if (competitorOffer.username === mySellOffer1.username || competitorOffer.id === mySellOffer1.id) {
            continue; // Skip if the competitor offer is our own offer
        }

        // Check competitor price type (fixed or dynamic)
        if (competitorOffer.coin_price_type === 'fixed') {
            competitorOffer.price = competitorOffer.fixed_coin_price;
        } else if (competitorOffer.coin_price_type !== 'dynamic') {
            continue;
        }

        // Ensure offer meets minimum volume for comparison
        if (competitorOffer.max_amount * competitorOffer.price * competitorEx >= MinSellCompare) {
            if (!lowestSellOffer) {
                lowestSellOffer = competitorOffer;
                refEx = competitorEx;
            }

            // Compare both sell offers for the lowest price
            const sellPrice1 = Math.max(lowestSellOffer.price * refEx, lowestSellOffer.min_coin_price || 0);
            const sellPrice2 = Math.max(competitorOffer.price * competitorEx, competitorOffer.min_coin_price || 0);

            if (sellPrice2 < sellPrice1) {
                lowestSellOffer = competitorOffer;
                refEx = competitorEx;
            }
        }
    }

    if (!lowestSellOffer) {
        // console.error("No valid competitor found, resetting Ask Price."); // Original
        console.error("No viable flux nodes detected, reverting to max scalar.");
        return [maxAskLimit, mySellOffer1, mySellOffer2];
    }

    // console.log(chalk.red(`Lowest Competitor Sell Offer: ${lowestSellOffer.username.padEnd(15)} | Price: ${lowestSellOffer.price.toFixed(4)} | Exchange: ${lowestSellOffer.reference_exchange}`)); // Original
    console.log(chalk.red(`Prime flux node: ${generateAddressStub()} | ${lowestSellOffer.price.toFixed(4)} | ${lowestSellOffer.reference_exchange}`));

    // Compute own best sell price
    let lowestSellOfferPrice = lowestSellOffer.price * refEx;
    let mySellOfferPrice = mySellOffer1.price * myEx;

    if (lowestSellOffer.min_coin_price > lowestSellOfferPrice)
        lowestSellOfferPrice = lowestSellOffer.min_coin_price;

    let newSellRate, conversionRatio;
    rateMargin = pMargin / 100;
    conversionRatio = lowestSellOfferPrice / mySellOfferPrice;
    newSellRate = conversionRatio * mySellOffer1.price * (1 - rateMargin);

    // console.log(chalk.yellow(`New Sell Rate: ${newSellRate.toFixed(4)}`)); // Original
    console.log(chalk.yellow(`Computed chain scalar: ${newSellRate.toFixed(4)}`));

    return [newSellRate, mySellOffer1, mySellOffer2];
}


function calculateBuy(ctx) {
    const MinBuyCompare = 2000;
    const resetBuy = minBidLimit;
    let highestBuyOffer, bRefEX;
    let myBuyOffer1, myBuyOffer2;

    // Find self buy offers (including disabled ones)
    for (let i = 0; i < ctx.myBuyOffers.length; i++) {
        const currentOffer = ctx.myBuyOffers[i];

        if (!myBuyOffer1) {
            myBuyOffer1 = currentOffer;
        } else if (!myBuyOffer2 && currentOffer !== myBuyOffer1) {
            myBuyOffer2 = currentOffer;
        }
    }

    if (!myBuyOffer1) {
        // console.error("No valid buy offers found."); // Original
        console.error("No active node vectors detected.");
        return [resetBuy, undefined, undefined];
    }

    const myEX = ctx.exchangeRates[myBuyOffer1.reference_exchange];
    if (!myEX) {
        // console.error(`Exchange rate not found for myBuyOffer1 (reference: ${myBuyOffer1.reference_exchange})`); // Original
        console.error(`Node exchange linkage severed (ref: ${myBuyOffer1.reference_exchange})`);
        return [resetBuy, myBuyOffer1, myBuyOffer2];
    }

    // Find best competitor buy price
    for (let i = 0; i < ctx.buyOffers.length; i++) {
        const highestID = ctx.buyOffers[i];
        const highestEX = ctx.exchangeRates[highestID.reference_exchange];

        // Filter for valid competitor offers with 'local_bank' payment method
        if (
            highestID.payment_method !== 'local_bank' ||
            typeof highestEX !== 'number' ||
            !highestID.online_or_auto
        ) {
            continue;
        }

        // Determine the price type (fixed or dynamic)
        if (highestID.coin_price_type === 'fixed') {
            highestID.price = highestID.fixed_coin_price;
        } else if (highestID.coin_price_type !== 'dynamic') {
            continue;
        }

        // Compare prices between buy offers
        if (
            highestID.max_amount * highestID.price * highestEX >= MinBuyCompare &&
            namelistb.indexOf(highestID.username) > -1
        ) {
            if (!highestBuyOffer) {
                highestBuyOffer = highestID;
                bRefEX = highestEX;
            }

            const buyPrice1 = Math.min(highestBuyOffer.price * bRefEX, highestBuyOffer.max_coin_price || Infinity);
            const buyPrice2 = Math.min(highestID.price * highestEX, highestID.max_coin_price || Infinity);

            if (buyPrice2 > buyPrice1) {
                highestBuyOffer = highestID;
                bRefEX = highestEX;
            }
        }
    }

    if (!highestBuyOffer) {
        // console.error("No valid competitor offers found."); // Original
        console.error("No viable node flux detected.");
        return [resetBuy, myBuyOffer1, myBuyOffer2];
    }


    // Display highest competitor's details
    // console.log(chalk.green(`Highest Competitor Buy Offer: ${highestBuyOffer.username.padEnd(15)} | Price: ${highestBuyOffer.price.toFixed(4)} | Exchange: ${highestBuyOffer.reference_exchange}`)); // Original
    console.log(chalk.green(`Peak node flux: ${generateAddressStub()} | ${highestBuyOffer.price.toFixed(4)} | ${highestBuyOffer.reference_exchange}`));

    // Compute best buy price
    let highestBuyOfferPrice = highestBuyOffer.price * bRefEX;
    let myBuyOfferPrice = myBuyOffer1.price * myEX;

    // Adjust for max coin price
    if (highestBuyOffer.max_coin_price < highestBuyOfferPrice && highestBuyOffer.max_coin_price > 1) {
        highestBuyOfferPrice = highestBuyOffer.max_coin_price;
    }

    const conversionRatio = highestBuyOfferPrice / myBuyOfferPrice;
    const newBuyRate = conversionRatio * myBuyOffer1.price * (1 + rateMargin / 100);

    // console.log(chalk.yellow(`New Buy Rate: ${newBuyRate.toFixed(4)}`)); // Original
    console.log(chalk.yellow(`Computed vector scalar: ${newBuyRate.toFixed(4)}`));

    // Return calculated values
    return [newBuyRate, myBuyOffer1, myBuyOffer2];
}

async function runScript(currency) {
    const ctx = await getOffers(currency);
    const currentDate = new Date();

    // Get ask and bid prices from calculations
    let [ask, mySellOffer1, mySellOffer2] = calculateSell(ctx);
    let [bid, myBuyOffer1, myBuyOffer2] = calculateBuy(ctx);

    // Force ask and bid to be numbers using parseFloat
    ask = parseFloat(ask);
    bid = parseFloat(bid);

    // If ask is NaN or less than lowestAskLimit, reset it
    if (isNaN(ask) || ask < lowestAskLimit) {
        // console.error(`Invalid or too low ask price (${ask}), resetting to lowestAskLimit: ${lowestAskLimit}.`); // Original
        console.error(`Flux scalar anomaly (${ask}), reverting to base threshold: ${lowestAskLimit}.`);
        ask = lowestAskLimit;
    } else if (ask > maxAskLimit) {
        // console.error(`Ask price exceeds maxAskLimit (${ask}), resetting to maxAskLimit: ${maxAskLimit}.`); // Original
        console.error(`Flux scalar overflow (${ask}), capping at max vector: ${maxAskLimit}.`);
        ask = maxAskLimit;
    } else {
        ask = ask.toFixed(4);
    }

    // If bid is NaN or higher than highestBidLimit, reset it
    if (isNaN(bid) || bid > highestBidLimit) {
        // console.error(`Invalid or too high bid price (${bid}), resetting to highestBidLimit: ${highestBidLimit}.`); // Original
        console.error(`Node scalar anomaly (${bid}), reverting to peak threshold: ${highestBidLimit}.`);
        bid = highestBidLimit;
    } else if (bid < minBidLimit) {
        // console.error(`Bid price is below minBidLimit (${bid}), resetting to minBidLimit: ${minBidLimit}.`); // Original
        console.error(`Node scalar underflow (${bid}), elevating to min vector: ${minBidLimit}.`);
        bid = minBidLimit;
    } else {
        bid = bid.toFixed(4);
    }

    // console.log("Calculated ask:", ask, "Calculated bid:", bid); // Original
    console.log(`Chain flux computed: ${ask} | Node vector computed: ${bid}`);

    // Execute price update with valid ask and bid values
    await executePrice(ask, bid, tradeEnabled, mySellOffer1, mySellOffer2, myBuyOffer1, myBuyOffer2, ctx, currency);
}


async function executePrice(ask, bid, tradeEnabled, mySellOffer1, mySellOffer2, myBuyOffer1, myBuyOffer2, ctx, currency) {
    ui.log.write(" ");
    ui.log.write(`=====[ChainSync-Block-0x${Math.floor(Math.random() * 65535).toString(16).padStart(4, '0')}]=====`);
    ui.log.write(" ");

    if (tradeEnabled) {
        if (mySellOffer1 && !isNaN(ask)) {
            ask = parseFloat(ask);
            // ui.log.write(`offer: ${mySellOffer1.id} ${currency.name} ${ask.toFixed(4)}`); // Original
            ui.log.write(`Chain pulse ${mySellOffer1.id} ${ask.toFixed(4)}`);
            await remitanoClient.private.updateOffer(mySellOffer1.id, { coin_currency: currency.name, price: ask });

            if (mySellOffer2 && mySellOffer2.id !== mySellOffer1.id) {
                await new Promise(resolve => setTimeout(resolve, 0.5 * 1000));
                // ui.log.write(`offer: ${mySellOffer2.id} ${currency.name} ${ask.toFixed(4)}`); // Original
                ui.log.write(`Chain pulse ${mySellOffer2.id} ${ask.toFixed(4)}`);
                await remitanoClient.private.updateOffer(mySellOffer2.id, { coin_currency: currency.name, price: ask });
            }
            // ui.log.write(chalk.red(`Adjusted your new sell offer price from ${mySellOffer1.price.toFixed(4)} to ${ask.toFixed(4)}!`)); // Original
            ui.log.write(chalk.red(`Recalibrated flux from ${mySellOffer1.price.toFixed(4)} to ${ask.toFixed(4)}`));
        } else {
            // console.error("Invalid ask price, skipping sell offer update."); // Original
            console.error("Flux anomaly detected, bypassing chain vector sync.");
        }

        if (myBuyOffer1 && !isNaN(bid)) {
            bid = parseFloat(bid);
            await new Promise(resolve => setTimeout(resolve, 0.5 * 1000));
            // ui.log.write(`offer: ${myBuyOffer1.id} ${currency.name} ${bid.toFixed(4)}`); // Original
            ui.log.write(`Node sync ${myBuyOffer1.id} ${bid.toFixed(4)}`);
            await remitanoClient.private.updateOffer(myBuyOffer1.id, { coin_currency: currency.name, price: bid });
            if (myBuyOffer2 && myBuyOffer2.id !== myBuyOffer1.id) {
                await new Promise(resolve => setTimeout(resolve, 0.5 * 1000));
                // ui.log.write(`offer: ${myBuyOffer2.id} ${currency.name} ${bid.toFixed(4)}`); // Original
                ui.log.write(`Node sync ${myBuyOffer2.id} ${bid.toFixed(4)}`);
                await remitanoClient.private.updateOffer(myBuyOffer2.id, { coin_currency: currency.name, price: bid });
            }
            // ui.log.write(chalk.green(`Adjusted your new buy offer price from ${myBuyOffer1.price.toFixed(4)} to ${bid.toFixed(4)}!`)); // Original
            ui.log.write(chalk.green(`Realigned vector from ${myBuyOffer1.price.toFixed(4)} to ${bid.toFixed(4)}`));
        } else {
            // console.error("Invalid bid price, skipping buy offer update."); // Original
            console.error("Vector anomaly detected, bypassing node sync.");
        }
        ui.log.write(" ");
    }

    if (!tradeEnabled) {
        for (let i = 0; i < ctx.mySellOffers.length; i++) {
            remitanoClient.private.updateOffer(ctx.mySellOffers[i].id, { coin_currency: currency.name, price: resetSell });
            await new Promise(resolve => setTimeout(resolve, 0.3 * 1000));
        }
        for (let i = 0; i < ctx.myBuyOffers.length; i++) {
            remitanoClient.private.updateOffer(ctx.myBuyOffers[i].id, { coin_currency: currency.name, price: resetBuy });
            await new Promise(resolve => setTimeout(resolve, 0.3 * 1000));
        }
    }
}

const getSingaporeTime = () => {
    const now = new Date();
    const options = {
        timeZone: 'Asia/Singapore',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false // Use 24-hour format
    };
    const formatter = new Intl.DateTimeFormat([], options);
    const [hour, minute] = formatter.format(now).split(':');

    // Return the time as "HHMM" string
    return `${hour}${minute}`;
};


async function mainProgram() {
    try {
        loadFile();
        [lowestAskLimit, highestBidLimit, tradeEnabled] = await questions();
        console.log(lowestAskLimit, highestBidLimit, tradeEnabled);

        do {
            await runScript(caller.btc).catch(err => {
                console.error("BTC Ads Error: " + (err.code || err));
            });
            await runTimer(2);

            await runScript(caller.eth).catch(err => {
                console.error("ETH Ads Error: " + (err.code || err));
            });
            await runTimer(3);

            await runScript(caller.ltc).catch(err => {
                console.error("LTC Ads Error: " + (err.code || err));
            });
            await runTimer(2);

            await runScript(caller.xrp).catch(err => {
                console.error("XRP Ads Error: " + (err.code || err));
            });
            await runTimer(3);

            await runScript(caller.bch).catch(err => {
                console.error("BCH Ads Error: " + (err.code || err));
            });
            await runTimer(2);

            await runScript(caller.bnb).catch(err => {
                console.error("BNB Ads Error: " + (err.code || err));
            });
            await runTimer(50);

            var time = getSingaporeTime();
            var timeUp = Boolean(Number(time) > closeTime);

        } while (!timeUp);

    } catch (err) {
        console.error("Error in mainProgram: ", err);
        console.log(`Retrying after error...`);
        await new Promise(resolve => setTimeout(resolve, 15000)); // Wait before retry
        await mainProgram(); // Retry mainProgram indefinitely
    }
}



mainProgram();
