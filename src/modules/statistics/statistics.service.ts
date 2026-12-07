import {
    toCurrentProductionStatisticsResponse,
    toDailyPerformanceStatisticsResponse,
    toHistoricalStatisticsResponse,
} from './mappers/statistics.mapper.js';
import { StatisticsRepository } from './repository/statistics.repository.js';
import type {
    DailyPerformanceStatisticsQuery,
    StatisticsDepartmentQuery,
    StatisticsQuery,
} from './types/requests/statistics.request.types.js';
import type {
    CurrentProductionStatisticsResponse,
    DailyPerformanceStatisticsResponse,
    HistoricalStatisticsResponse,
} from './types/responses/statistics.response.types.js';

const statisticsRepository = new StatisticsRepository();

export class StatisticsService {
    /**
     * Agreguje historię zamówień i braków dla wskazanego działu lub wszystkich działów, uwzględniając także archiwum.
     * Zakres dat filtruje po utworzeniu zamówienia i aktualizacji braku; na tych danych buduje rankingi, trendy i zestawienia ukończeń.
     */
    async getHistoricalStatistics(
        query: StatisticsQuery,
    ): Promise<HistoricalStatisticsResponse> {
        const [orderItems, shortages] = await Promise.all([
            statisticsRepository.findHistoricalOrderItems(query),
            statisticsRepository.findHistoricalShortages(query),
        ]);

        return toHistoricalStatisticsResponse({ orderItems, shortages });
    }

    /**
     * Agreguje pozycje niearchiwalnych zamówień i niearchiwalne braki dla wybranego działu lub wszystkich działów.
     * Zwraca postęp według statusów końcowych, ukończenia od początku dnia, najbliższy termin i ranking pracowników.
     */
    async getCurrentProductionStatistics(
        query: StatisticsDepartmentQuery,
    ): Promise<CurrentProductionStatisticsResponse> {
        const [orderItems, shortages] = await Promise.all([
            statisticsRepository.findCurrentOrderItems(query.department),
            statisticsRepository.findCurrentShortages(query.department),
        ]);

        return toCurrentProductionStatisticsResponse({ orderItems, shortages });
    }

    /**
     * Zestawia liczbę pozycji i ilości wycięte oraz ukończone w zakresie dat, także dla rekordów archiwalnych.
     * Osobno filtruje daty cięcia i ukończenia; z ukończeń buduje ranking autorów i tempo produkcji, uwzględniając pełny końcowy dzień UTC.
     */
    async getDailyPerformanceStatistics(
        query: DailyPerformanceStatisticsQuery,
    ): Promise<DailyPerformanceStatisticsResponse> {
        const [
            completedOrderItems,
            cutOrderItems,
            completedShortages,
            cutShortages,
        ] =
            await Promise.all([
                statisticsRepository.findOrderItemsFinishedInDateRange(query),
                statisticsRepository.findOrderItemsCutInDateRange(query),
                statisticsRepository.findShortagesFinishedInDateRange(query),
                statisticsRepository.findShortagesCutInDateRange(query),
            ]);

        return toDailyPerformanceStatisticsResponse({
            completedOrderItems,
            cutOrderItems,
            completedShortages,
            cutShortages,
        });
    }
}
