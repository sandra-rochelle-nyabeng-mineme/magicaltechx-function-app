const { app } = require("@azure/functions");
const sql = require("mssql");
const { parse } = require("csv-parse/sync");

app.storageBlob("BlobTrigger1", {
    path: "incoming/{name}",
    connection: "stmagicaltechxdata_STORAGE",
    handler: async (blob, context) => {

        context.log(`🟦 New blob received: ${context.triggerMetadata.name}`);

        try {
            // 1️⃣ Convert blob buffer → text
            const csvText = blob.toString();

            // 2️⃣ Parse CSV
            const records = parse(csvText, {
                columns: true,
                skip_empty_lines: true
            });

            context.log(`📄 ${records.length} rows found in the CSV`);

            // 3️⃣ Connect to SQL
            const pool = await sql.connect(process.env.SqlConnectionString);

            for (const r of records) {
                await pool.request()
            .input("FullName", sql.NVarChar, r.FullName)
            .input("Email", sql.NVarChar, r.Email)
            .input("Phone", sql.NVarChar, r.Phone)
            .input("Country", sql.NVarChar, r.Country)
            .input("SignupDate", sql.DateTime, r.SignupDate || null)
                    .query(`
                        INSERT INTO Customers 
                        (FullName, Email, Phone, Country, SignupDate)
                        VALUES (@FullName, @Email, @Phone, @Country, @SignupDate)
                    `);
            }

            context.log("✅ SQL insertion complete!");

        //----------------------------------
// COPY PROCESSED VERSION TO /processed
//----------------------------------

const { BlobServiceClient } = require("@azure/storage-blob");

const storageConn = process.env.stmagicaltechxdata_STORAGE;
const blobService = BlobServiceClient.fromConnectionString(storageConn);

// Containers
const incomingContainer = blobService.getContainerClient("incoming");
const processedContainer = blobService.getContainerClient("processed");

// Ensure container exists
await processedContainer.createIfNotExists();

// Destination blob client
const destBlob = processedContainer.getBlockBlobClient(context.triggerMetadata.name);

// Upload *processed* blob (the Buffer you already used)
await destBlob.upload(blob, blob.length);

context.log(`✔ Processed blob saved to processed/${context.triggerMetadata.name}`);

        } catch (err) {
            context.log("❌ ERROR:", err);
            throw err;
        }
    }
});
