import type { NextFunction, Request, Response } from 'express';
import {
    addProductSchema,
    getProductsQuerySchema,
    patchProductSchema,
    patchProductStockSettingsSchema,
    productIdSchema,
} from '../schemas/products.schema.js';
import { ProductsService } from '../services/products.service.js';
import type {
    DeleteProductResponse,
    ProductResponse,
    ProductsPageResponse,
} from '../types/responses/products.response.types.js';
import {
    deleteProductCreateUploads,
    parseProductCreateUploads,
} from '../uploads/products.upload.js';

const productsService = new ProductsService();

export class ProductsController {

    async getProducts(
        req: Request,
        res: Response<ProductResponse[] | ProductsPageResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const query = getProductsQuerySchema.parse(req.query);
            const products = await productsService.getProducts(query, req.session.user!);

            res.json(products);
        } catch (error) {
            next(error);
        }
    }

    async getProduct(req: Request, res: Response<ProductResponse>, next: NextFunction): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const product = await productsService.getProduct(params.id, req.session.user!);

            res.json(product);
        } catch (error) {
            next(error);
        }
    }

    async addProduct(req: Request, res: Response<ProductResponse>, next: NextFunction): Promise<void> {
        try {
            const input = addProductSchema.parse(req.body);
            const uploadedFiles = parseProductCreateUploads(req);
            const product = await productsService.addProduct(input, req.session.user!, uploadedFiles);

            res.status(201).json(product);
        } catch (error) {
            await deleteProductCreateUploads(req);
            next(error);
        }
    }

    async patchProduct(req: Request, res: Response<ProductResponse>, next: NextFunction): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);
            const input = patchProductSchema.parse(req.body);
            const product = await productsService.patchProduct(
                params.id,
                input,
                req.session.user!,
                req.header('x-client-id'),
            );

            res.json(product);
        } catch (error) {
            next(error);
        }
    }

    async patchProductStockSettings(req: Request, res: Response<ProductResponse>, next: NextFunction): Promise<void> {
        try {
            const { id } = productIdSchema.parse(req.params);
            const input = patchProductStockSettingsSchema.parse(req.body);
            const product = await productsService.patchProduct(id, input, req.session.user!, req.header('x-client-id'));

            res.json(product);
        } catch (error) {
            next(error);
        }
    }

    async deleteProduct(req: Request, res: Response<DeleteProductResponse>, next: NextFunction): Promise<void> {
        try {
            const params = productIdSchema.parse(req.params);

            await productsService.deleteProduct(params.id, req.session.user!);

            res.json({ message: 'Product successfully deleted.' });
        } catch (error) {
            next(error);
        }
    }
}
