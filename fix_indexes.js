const mongoose = require('mongoose');
require('dotenv').config();

const MigrationState = require('./src/models/MigrationState');

async function fixIndexes() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/whatsapp-system');
        console.log('Connected to MongoDB');

        const collection = mongoose.connection.collection('migrationstates');
        
        console.log('\n📋 Current indexes:');
        const indexes = await collection.getIndexes();
        console.log(JSON.stringify(indexes, null, 2));

        console.log('\n📊 Current documents:');
        const docs = await MigrationState.find();
        docs.forEach(doc => {
            console.log(`  botId: ${doc.botId}, targetGroup: "${doc.targetGroup}", dailyCount: ${doc.dailyCount}`);
        });

        console.log('\n🔄 Dropping old indexes and rebuilding...');
        try {
            await collection.dropIndex('botId_1');
            console.log('  ✓ Dropped botId_1 index');
        } catch (e) {
            console.log('  (No botId_1 index to drop)');
        }
        
        console.log('\n✅ Building correct indexes...');
        try {
            await collection.dropIndex('botId_1_targetGroup_1');
            console.log('  ✓ Dropped old compound index');
        } catch (e) {
            console.log('  (No old compound index to drop)');
        }
        
        await MigrationState.collection.createIndex({ botId: 1, targetGroup: 1 }, { unique: true });
        console.log('✅ Created unique index on {botId, targetGroup}');

        console.log('\n📋 Rebuilt indexes:');
        const newIndexes = await collection.getIndexes();
        console.log(JSON.stringify(newIndexes, null, 2));

        await mongoose.disconnect();
        process.exit(0);
    } catch (e) {
        console.error('Error:', e.message);
        process.exit(1);
    }
}

fixIndexes();
