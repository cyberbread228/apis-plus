const express = require('express');
const cors = require('cors');
const path = require('path');
const { Sequelize, DataTypes } = require('sequelize');
const fs = require('fs').promises;

// Инициализация базы данных
const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, 'database.sqlite'),
    logging: false
});

// Модель товара
const Product = sequelize.define('Product', {
    ProductID: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    Name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    Category: {
        type: DataTypes.STRING,
        allowNull: false
    },
    Description: {
        type: DataTypes.TEXT
    },
    CreatedDate: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    },
    DefaultGrade: { // Основной сорт, который отображается на сайте изначально
        type: DataTypes.STRING,
        defaultValue: 'Экстра'
    },
    MainImageURL: { // Основное изображение
        type: DataTypes.STRING
    },
    IsFeatured: { // Рекомендуемый товар
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    IsAvailable: { // Статус доступности
        type: DataTypes.BOOLEAN,
        defaultValue: true
    }
});

// Модель сорта (варианта) - например, "Экстра", "А", "Б"
const ProductGrade = sequelize.define('ProductGrade', {
    GradeID: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    ProductID: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: Product,
            key: 'ProductID'
        }
    },
    Name: { // Название сорта: "Экстра", "А", "Б" и т.д.
        type: DataTypes.STRING,
        allowNull: false
    },
    Description: {
        type: DataTypes.TEXT
    },
    SortOrder: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    IsDefault: { // Является ли этот сорт основным (отображается по умолчанию)
        type: DataTypes.BOOLEAN,
        defaultValue: false
    }
});

// Модель размера для сорта - конкретная комбинация размеров с ценой
const ProductSize = sequelize.define('ProductSize', {
    SizeID: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    GradeID: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: ProductGrade,
            key: 'GradeID'
        }
    },
    ProductID: { // Для быстрого поиска
        type: DataTypes.INTEGER,
        allowNull: false
    },
    Thickness: { // Толщина в мм
        type: DataTypes.FLOAT,
        allowNull: false
    },
    Width: { // Ширина в мм
        type: DataTypes.FLOAT,
        allowNull: false
    },
    Length: { // Длина в мм
        type: DataTypes.FLOAT,
        allowNull: false
    },
    Volume: { // Объем в м³ (может вычисляться автоматически)
        type: DataTypes.FLOAT
    },
    PricePerCubicMeter: { // Цена за кубический метр
        type: DataTypes.FLOAT,
        allowNull: false
    },
    PricePerPiece: { // Цена за штуку
        type: DataTypes.FLOAT
    },
 
    PricePerLinearMeter: { // Цена за погонный метр
        type: DataTypes.FLOAT
    },
    Stock: { // Количество на складе
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    IsAvailable: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    }
});

// Оставляем модель для изображений
const ProductImage = sequelize.define('ProductImage', {
    ImageID: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    ProductID: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
            model: Product,
            key: 'ProductID'
        }
    },
    ImageURL: {
        type: DataTypes.STRING,
        allowNull: false
    },
    SortOrder: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    }
});

// Обновляем связи
Product.hasMany(ProductGrade, { foreignKey: 'ProductID', onDelete: 'CASCADE' });
ProductGrade.belongsTo(Product, { foreignKey: 'ProductID' });

ProductGrade.hasMany(ProductSize, { foreignKey: 'GradeID', onDelete: 'CASCADE' });
ProductSize.belongsTo(ProductGrade, { foreignKey: 'GradeID' });

Product.hasMany(ProductSize, { foreignKey: 'ProductID', onDelete: 'CASCADE' });
ProductSize.belongsTo(Product, { foreignKey: 'ProductID' });

Product.hasMany(ProductImage, { foreignKey: 'ProductID', onDelete: 'CASCADE' });
ProductImage.belongsTo(Product, { foreignKey: 'ProductID' });

// Настройка Express
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use('/images', express.static(path.join(__dirname, 'images')));
app.use(express.static('public'));

// Создаем папки если их нет
async function createFolders() {
    const folders = [
        'public',
        'public/images',
        'public/images/products'
    ];

    for (const folder of folders) {
        const fullPath = path.join(__dirname, folder);
        try {
            await fs.access(fullPath);
        } catch {
            await fs.mkdir(fullPath, { recursive: true });
            console.log(`✅ Создана папка: ${folder}`);
        }
    }
}

// Функция расчета объема
function calculateVolume(thickness, width, length) {
    // Переводим все в метры
    const thicknessM = thickness / 1000; // мм -> м
    const widthM = width / 1000; // мм -> м
    const lengthM = length / 1000; // мм -> м

    return thicknessM * widthM * lengthM;
    const volume = thicknessM * widthM * lengthM;
    // Округляем до 4 знаков после запятой для точности
    return parseFloat(volume.toFixed(6));
}

// Функция расчета цен для разных единиц измерения
// Функция расчета цен для разных единиц измерения
function calculatePrices(volume, pricePerCubicMeter, thickness, width) {
    let pricePerPiece = pricePerCubicMeter * volume;
    let pricePerLinearMeter = 0;

    // Рассчитываем цену за погонный метр только если есть толщина и ширина
    if (thickness && width) {
        // Переводим все в метры для расчета
        const thicknessM = thickness / 1000; // мм -> м
        const widthM = width / 1000; // мм -> м

        if (thicknessM > 0 && widthM > 0) {
            // Площадь сечения в м²
            const crossSectionArea = thicknessM * widthM;
            if (crossSectionArea > 0) {
                // Цена за погонный метр = цена за куб * площадь сечения
                pricePerLinearMeter = pricePerCubicMeter * crossSectionArea;
            }
        }
    }

    return {
        pricePerPiece,

        pricePerLinearMeter
    };
}

// Синхронизация БД
async function syncDatabase() {
    try {
        await sequelize.authenticate();
        console.log('✅ Подключение к БД установлено');

        await sequelize.sync({ force: false });
        console.log('✅ База данных синхронизирована');

        await seedInitialData();
    } catch (error) {
        console.error('❌ Ошибка синхронизации БД:', error);
        console.log('⚠️ Продолжаем работу с текущей структурой БД');
    }
}

// Тестовые данные с описаниями
// Тестовые данные с описаниями
async function seedInitialData() {
    try {
        const productCount = await Product.count();
        if (productCount === 0) {
            // Создаем основной товар - Вагонка "Штиль"
            const product = await Product.create({
                Name: 'Вагонка "Штиль"',
                Category: 'board',
                Description: 'Вагонка типа "Штиль" для внутренней отделки помещений. Плоская поверхность с фасками по краям.',
                DefaultGrade: 'Экстра',
                MainImageURL: '/images/products/vagonka1.jpg',
                IsAvailable: true,
                IsFeatured: true
            });

            // Создаем изображения товара
            await ProductImage.bulkCreate([
                {
                    ProductID: product.ProductID,
                    ImageURL: '/images/products/vagonka1.jpg',
                    SortOrder: 1
                },
                {
                    ProductID: product.ProductID,
                    ImageURL: '/images/products/vagonka2.jpg',
                    SortOrder: 2
                }
            ]);

            // Создаем сорта для этого товара
            const gradeExtra = await ProductGrade.create({
                ProductID: product.ProductID,
                Name: 'Экстра',
                Description: 'Высший сорт, без сучков и дефектов',
                SortOrder: 1,
                IsDefault: true
            });

            const gradeA = await ProductGrade.create({
                ProductID: product.ProductID,
                Name: 'А',
                Description: 'Первый сорт, минимальные сучки',
                SortOrder: 2,
                IsDefault: false
            });

            const gradeB = await ProductGrade.create({
                ProductID: product.ProductID,
                Name: 'Б',
                Description: 'Второй сорт, допустимы небольшие дефекты',
                SortOrder: 3,
                IsDefault: false
            });

            // Создаем размеры для сорта "Экстра"
            const sizeExtra1 = await ProductSize.create({
                ProductID: product.ProductID,
                GradeID: gradeExtra.GradeID,
                Thickness: 12.00,
                Width: 96.00,
                Length: 2000.00,
                Volume: calculateVolume(12.00, 96.00, 2000.00),
                PricePerCubicMeter: 52000,
                PricePerPiece: null,

                PricePerLinearMeter: null,
                Stock: 150,
                IsAvailable: true
            });

            // Вычисляем цены для других единиц
            const pricesExtra1 = calculatePrices(sizeExtra1.Volume, sizeExtra1.PricePerCubicMeter,
                sizeExtra1.Thickness, sizeExtra1.Width);
            await sizeExtra1.update({
                PricePerPiece: pricesExtra1.pricePerPiece,

                PricePerLinearMeter: pricesExtra1.pricePerLinearMeter
            });

            const sizeExtra2 = await ProductSize.create({
                ProductID: product.ProductID,
                GradeID: gradeExtra.GradeID,
                Thickness: 12.00,
                Width: 120.00,
                Length: 2000.00,
                Volume: calculateVolume(12.00, 120.00, 2000.00),
                PricePerCubicMeter: 62000,
                PricePerPiece: null,
 
                PricePerLinearMeter: null,
                Stock: 100,
                IsAvailable: true
            });

            const pricesExtra2 = calculatePrices(sizeExtra2.Volume, sizeExtra2.PricePerCubicMeter,
                sizeExtra2.Thickness, sizeExtra2.Width);
            await sizeExtra2.update({
                PricePerPiece: pricesExtra2.pricePerPiece,
         
                PricePerLinearMeter: pricesExtra2.pricePerLinearMeter
            });

            // Создаем размеры для сорта "А" - ЭТО БЫЛО ПРОПУЩЕНО
            const sizeA1 = await ProductSize.create({
                ProductID: product.ProductID,
                GradeID: gradeA.GradeID,
                Thickness: 12.00,
                Width: 96.00,
                Length: 2000.00,
                Volume: calculateVolume(12.00, 96.00, 2000.00),
                PricePerCubicMeter: 45000,
                PricePerPiece: null,
       
                PricePerLinearMeter: null,
                Stock: 200,
                IsAvailable: true
            });

            const pricesA1 = calculatePrices(sizeA1.Volume, sizeA1.PricePerCubicMeter,
                sizeA1.Thickness, sizeA1.Width);
            await sizeA1.update({
                PricePerPiece: pricesA1.pricePerPiece,
         
                PricePerLinearMeter: pricesA1.pricePerLinearMeter
            });

            console.log('✅ Тестовые данные с сортами и размерами добавлены');
        }
    } catch (error) {
        console.error('❌ Ошибка добавления тестовых данных:', error);
    }
}

// ==================== API РОУТЫ ====================

// Проверка здоровья
app.get('/api/health', async (req, res) => {
    try {
        await sequelize.authenticate();
        res.json({
            status: 'healthy',
            database: 'SQLite connected',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({
            status: 'unhealthy',
            database: 'disconnected',
            error: error.message
        });
    }
});

// Получить все изображения из указанной папки
app.get('/api/images', async (req, res) => {
    try {
        const imagesPath = 'images';

        // Читаем все файлы и папки
        const items = await fs.readdir(imagesPath, { withFileTypes: true });

        // Собираем все изображения рекурсивно
        const imageFiles = [];

        async function scanDirectory(dirPath, relativePath = '') {
            const items = await fs.readdir(dirPath, { withFileTypes: true });

            for (const item of items) {
                const fullPath = path.join(dirPath, item.name);
                const relativeItemPath = relativePath ? path.join(relativePath, item.name) : item.name;

                if (item.isDirectory()) {
                    // Рекурсивно сканируем подпапки
                    await scanDirectory(fullPath, relativeItemPath);
                } else {
                    // Проверяем, является ли файл изображением
                    const ext = path.extname(item.name).toLowerCase();
                    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];

                    if (imageExtensions.includes(ext)) {
                        imageFiles.push({
                            name: item.name,
                            path: `/images/${relativeItemPath}`.replace(/\\/g, '/'),
                            fullPath: fullPath,
                            relativePath: relativeItemPath
                        });
                    }
                }
            }
        }

        await scanDirectory(imagesPath);

        console.log(`📁 Найдено ${imageFiles.length} изображений в папке: ${imagesPath}`);

        res.json(imageFiles);
    } catch (error) {
        console.error('❌ Ошибка чтения изображений:', error);
        res.status(500).json({
            error: 'Не удалось загрузить изображения',
            details: error.message,
            path: './images'
        });
    }
});

app.post('/api/upload-image', async (req, res) => {
    try {
        const { base64, filename } = req.body;

        if (!base64 || !filename) {
            return res.status(400).json({ error: 'Отсутствуют данные изображения' });
        }

        // Определяем расширение файла
        const match = base64.match(/^data:image\/(\w+);base64,/);
        if (!match) {
            return res.status(400).json({ error: 'Некорректный формат изображения' });
        }

        const ext = match[1];
        const imageData = base64.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(imageData, 'base64');

        // Путь для сохранения
        const uploadPath = './images/products';

        // Создаем папку если не существует
        await fs.mkdir(uploadPath, { recursive: true });

        // Генерируем уникальное имя файла
        const uniqueName = `${Date.now()}-${filename}`;
        const filePath = path.join(uploadPath, uniqueName);

        // Сохраняем файл
        await fs.writeFile(filePath, buffer);

        // Возвращаем путь для использования в БД
        const imageUrl = `/images/products/${uniqueName}`;

        res.json({
            success: true,
            url: imageUrl,
            filename: uniqueName
        });

    } catch (error) {
        console.error('❌ Ошибка загрузки изображения:', error);
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/images/:filename', async (req, res) => {
    try {
        const { filename } = req.params;
        const filePath = path.join('./images', filename);

        await fs.unlink(filePath);

        res.json({ success: true, message: 'Изображение удалено' });
    } catch (error) {
        console.error('❌ Ошибка удаления изображения:', error);
        res.status(500).json({ error: error.message });
    }
});

// Получить все товары (публичный доступ)
app.get('/api/products', async (req, res) => {
    try {
        const { category, featured } = req.query;
        let where = { IsAvailable: true };

        if (category) where.Category = category;
        if (featured === 'true') where.IsFeatured = true;

        const products = await Product.findAll({
            where,
            order: [['CreatedDate', 'DESC']]
        });

        // Добавляем полный путь к изображениям
        const productsWithFullImageUrl = products.map(product => {
            const productData = product.toJSON();
            if (productData.MainImageURL && !productData.MainImageURL.startsWith('http')) {
                if (productData.MainImageURL.startsWith('/')) {
                    productData.MainImageURL = `http://localhost:${PORT}${productData.MainImageURL}`;
                } else if (productData.MainImageURL.startsWith('images/')) {
                    productData.MainImageURL = `http://localhost:${PORT}/${productData.MainImageURL}`;
                }
            }
            return productData;
        });

        res.json(productsWithFullImageUrl);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Получить один товар
app.get('/api/products/:id', async (req, res) => {
    try {
        const product = await Product.findByPk(req.params.id);
        if (product) {
            // Добавляем полный путь к изображению
            const productData = product.toJSON();
            if (productData.MainImageURL && !productData.MainImageURL.startsWith('http')) {
                if (productData.MainImageURL.startsWith('/')) {
                    productData.MainImageURL = `http://localhost:${PORT}${productData.MainImageURL}`;
                } else if (productData.MainImageURL.startsWith('images/')) {
                    productData.MainImageURL = `http://localhost:${PORT}/${productData.MainImageURL}`;
                }
            }
            res.json(productData);
        } else {
            res.status(404).json({ error: 'Товар не найден' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Получить все изображения для товара
app.get('/api/products/:id/images', async (req, res) => {
    try {
        const images = await ProductImage.findAll({
            where: { ProductID: req.params.id },
            order: [['SortOrder', 'ASC']]
        });

        // Добавляем полный путь
        const imagesWithFullUrl = images.map(img => {
            const imgData = img.toJSON();
            if (imgData.ImageURL && !imgData.ImageURL.startsWith('http')) {
                if (imgData.ImageURL.startsWith('/')) {
                    imgData.ImageURL = `http://localhost:${PORT}${imgData.ImageURL}`;
                } else if (imgData.ImageURL.startsWith('images/')) {
                    imgData.ImageURL = `http://localhost:${PORT}/${imgData.ImageURL}`;
                }
            }
            return imgData;
        });

        res.json(imagesWithFullUrl);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Получить все сорта для товара
app.get('/api/products/:id/grades', async (req, res) => {
    try {
        const grades = await ProductGrade.findAll({
            where: { ProductID: req.params.id },
            order: [['SortOrder', 'ASC'], ['Name', 'ASC']]
        });
        res.json(grades);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Получить все размеры для сорта
app.get('/api/grades/:id/sizes', async (req, res) => {
    try {
        const sizes = await ProductSize.findAll({
            where: { GradeID: req.params.id, IsAvailable: true },
            order: [
                ['Thickness', 'ASC'],
                ['Width', 'ASC'],
                ['Length', 'ASC']
            ]
        });
        res.json(sizes);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Получить все размеры для товара (всех сортов)
app.get('/api/products/:id/sizes', async (req, res) => {
    try {
        const sizes = await ProductSize.findAll({
            where: { ProductID: req.params.id, IsAvailable: true },
            include: [{
                model: ProductGrade,
                attributes: ['Name', 'Description']
            }],
            order: [
                ['Thickness', 'ASC'],
                ['Width', 'ASC'],
                ['Length', 'ASC']
            ]
        });
        res.json(sizes);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Получить все размеры для товара по сорту
app.get('/api/products/:id/sizes-by-grade', async (req, res) => {
    try {
        const product = await Product.findByPk(req.params.id);
        if (!product) {
            return res.status(404).json({ error: 'Товар не найден' });
        }

        // Получаем все сорта товара с их размерами
        const grades = await ProductGrade.findAll({
            where: { ProductID: req.params.id },
            include: [{
                model: ProductSize,
                where: { IsAvailable: true },
                required: false,
                order: [
                    ['Thickness', 'ASC'],
                    ['Width', 'ASC'],
                    ['Length', 'ASC']
                ]
            }],
            order: [['SortOrder', 'ASC']]
        });

        res.json(grades);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== АДМИН API ====================

// Админ: получить все товары
app.get('/api/admin/products', async (req, res) => {
    try {
        const products = await Product.findAll({
            order: [['CreatedDate', 'DESC']]
        });

        // Добавляем полный путь к изображениям
        const productsWithFullImageUrl = products.map(product => {
            const productData = product.toJSON();
            if (productData.MainImageURL && !productData.MainImageURL.startsWith('http')) {
                if (productData.MainImageURL.startsWith('/')) {
                    productData.MainImageURL = `http://localhost:${PORT}${productData.MainImageURL}`;
                } else if (productData.MainImageURL.startsWith('images/')) {
                    productData.MainImageURL = `http://localhost:${PORT}/${productData.MainImageURL}`;
                }
            }
            return productData;
        });

        res.json(productsWithFullImageUrl);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: добавить товар
app.post('/api/admin/products', async (req, res) => {
    try {
        const { Name, Category, Description, DefaultGrade, MainImageURL, IsAvailable, IsFeatured } = req.body;

        // Создаем товар
        const product = await Product.create({
            Name,
            Category,
            Description,
            DefaultGrade,
            MainImageURL,
            IsAvailable: IsAvailable !== undefined ? IsAvailable : true,
            IsFeatured: IsFeatured !== undefined ? IsFeatured : false
        });

        res.json({
            success: true,
            product,
            message: 'Товар добавлен'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: обновить товар
app.put('/api/admin/products/:id', async (req, res) => {
    try {
        const product = await Product.findByPk(req.params.id);
        if (!product) {
            return res.status(404).json({ error: 'Товар не найден' });
        }

        const updateData = req.body;

        // Обрабатываем MainImageURL
        if (updateData.MainImageURL && updateData.MainImageURL.includes('localhost:3000')) {
            updateData.MainImageURL = updateData.MainImageURL.replace(`http://localhost:${PORT}`, '');
        }

        await product.update(updateData);
        res.json({
            success: true,
            product,
            message: 'Товар обновлен'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: обновить статус товара
app.put('/api/admin/products/:id/status', async (req, res) => {
    try {
        const { isAvailable } = req.body;
        const product = await Product.findByPk(req.params.id);

        if (!product) {
            return res.status(404).json({ error: 'Товар не найден' });
        }

        // Обновляем основной товар
        await product.update({ IsAvailable: isAvailable });

        res.json({
            success: true,
            product,
            message: 'Статус товара обновлен'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: удалить товар
app.delete('/api/admin/products/:id', async (req, res) => {
    try {
        const product = await Product.findByPk(req.params.id);
        if (!product) {
            return res.status(404).json({ error: 'Товар не найден' });
        }

        await product.destroy();
        res.json({
            success: true,
            message: 'Товар удален'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: управление изображениями товара
app.get('/api/admin/products/:id/images', async (req, res) => {
    try {
        const images = await ProductImage.findAll({
            where: { ProductID: req.params.id },
            order: [['SortOrder', 'ASC']]
        });
        res.json(images);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/admin/products/:id/images', async (req, res) => {
    try {
        const imageData = {
            ...req.body,
            ProductID: req.params.id
        };

        const image = await ProductImage.create(imageData);
        res.json({
            success: true,
            image,
            message: 'Изображение добавлено'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/admin/images/:id', async (req, res) => {
    try {
        const image = await ProductImage.findByPk(req.params.id);
        if (!image) {
            return res.status(404).json({ error: 'Изображение не найден' });
        }

        await image.update(req.body);
        res.json({
            success: true,
            image,
            message: 'Изображение обновлено'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/admin/images/:id', async (req, res) => {
    try {
        const image = await ProductImage.findByPk(req.params.id);
        if (!image) {
            return res.status(404).json({ error: 'Изображение не найден' });
        }

        await image.destroy();
        res.json({
            success: true,
            message: 'Изображение удалено'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: управление сортами
app.get('/api/admin/products/:id/grades', async (req, res) => {
    try {
        const grades = await ProductGrade.findAll({
            where: { ProductID: req.params.id },
            order: [['SortOrder', 'ASC']]
        });
        res.json(grades);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/admin/products/:id/grades', async (req, res) => {
    try {
        const gradeData = {
            ...req.body,
            ProductID: req.params.id
        };
        const grade = await ProductGrade.create(gradeData);
        res.json({ success: true, grade });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/admin/grades/:id', async (req, res) => {
    try {
        const grade = await ProductGrade.findByPk(req.params.id);
        if (!grade) {
            return res.status(404).json({ error: 'Сорт не найден' });
        }

        await grade.update(req.body);
        res.json({
            success: true,
            grade,
            message: 'Сорт обновлен'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/admin/grades/:id', async (req, res) => {
    try {
        const grade = await ProductGrade.findByPk(req.params.id);
        if (!grade) {
            return res.status(404).json({ error: 'Сорт не найден' });
        }

        await grade.destroy();
        res.json({
            success: true,
            message: 'Сорт удален'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Админ: управление размерами
app.get('/api/admin/grades/:id/sizes', async (req, res) => {
    try {
        const sizes = await ProductSize.findAll({
            where: { GradeID: req.params.id },
            order: [['Thickness', 'ASC'], ['Width', 'ASC']]
        });
        res.json(sizes);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/admin/grades/:id/sizes', async (req, res) => {
    try {
        const sizeData = {
            ...req.body,
            GradeID: req.params.id,
            ProductID: req.body.ProductID
        };

        // Если объем не указан, рассчитываем его
        if (!sizeData.Volume && sizeData.Thickness && sizeData.Width && sizeData.Length) {
            sizeData.Volume = calculateVolume(sizeData.Thickness, sizeData.Width, sizeData.Length);
        }

        // Если цены за другие единицы не указаны, рассчитываем их
        if (sizeData.PricePerCubicMeter && sizeData.Volume) {
            const prices = calculatePrices(sizeData.Volume, sizeData.PricePerCubicMeter,
                sizeData.Thickness, sizeData.Width);
            sizeData.PricePerPiece = prices.pricePerPiece;
  
            sizeData.PricePerLinearMeter = prices.pricePerLinearMeter;
        }

        const size = await ProductSize.create(sizeData);
        res.json({ success: true, size });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/admin/sizes/:id', async (req, res) => {
    try {
        const size = await ProductSize.findByPk(req.params.id);
        if (!size) {
            return res.status(404).json({ error: 'Размер не найден' });
        }

        const updateData = req.body;

        // Если изменились размеры, пересчитываем объем
        if ((updateData.Thickness !== undefined || updateData.Width !== undefined || updateData.Length !== undefined) &&
            !updateData.Volume) {
            const thickness = updateData.Thickness || size.Thickness;
            const width = updateData.Width || size.Width;
            const length = updateData.Length || size.Length;
            updateData.Volume = calculateVolume(thickness, width, length);
        }

        // Если изменилась цена за куб или объем, пересчитываем другие цены
        if ((updateData.PricePerCubicMeter !== undefined || updateData.Volume !== undefined) &&
            size.Volume && (updateData.PricePerCubicMeter || size.PricePerCubicMeter)) {
            const volume = updateData.Volume || size.Volume;
            const pricePerCubicMeter = updateData.PricePerCubicMeter || size.PricePerCubicMeter;
            const thickness = updateData.Thickness || size.Thickness;
            const width = updateData.Width || size.Width;
            const prices = calculatePrices(volume, pricePerCubicMeter, thickness, width);

            updateData.PricePerPiece = prices.pricePerPiece;
  
            updateData.PricePerLinearMeter = prices.pricePerLinearMeter;
        }

        await size.update(updateData);
        res.json({
            success: true,
            size,
            message: 'Размер обновлен'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/admin/sizes/:id', async (req, res) => {
    try {
        const size = await ProductSize.findByPk(req.params.id);
        if (!size) {
            return res.status(404).json({ error: 'Размер не найден' });
        }

        await size.destroy();
        res.json({
            success: true,
            message: 'Размер удален'
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Запуск сервера
async function startServer() {
    try {
        await createFolders();
        await syncDatabase();

        app.listen(PORT, () => {
            console.log(`🌲 Сервер запущен на http://localhost:${PORT}`);
            console.log(`📁 База данных: database.sqlite`);
            console.log(`🛒 Сайт: http://localhost:${PORT}/index2.html`);
            console.log(`🔧 Админка: http://localhost:${PORT}/admin.html`);
            console.log(`🖼️  API изображений: http://localhost:${PORT}/api/images`);
        });
    } catch (error) {
        console.error('❌ Ошибка запуска сервера:', error);
        process.exit(1);
    }
}

startServer();