import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { ChatController } from './controllers/chat.controller.js';
import { ChatGroupsController } from './controllers/chatGroups.controller.js';
import { OrderChatController } from './controllers/orderChat.controller.js';

const canReadChat = requireModule([
    { module: modules.chat, level: accessLevels.read },
]);
const canWriteChat = requireModule([
    { module: modules.chat, level: accessLevels.write },
]);
const canManageChat = requireModule([
    { module: modules.chat, level: accessLevels.manage },
]);

const chatRouter = Router();
const chatController = new ChatController();
const chatGroupsController = new ChatGroupsController();
const orderChatController = new OrderChatController();

chatRouter.get('/users', canReadChat, chatController.getUsers);

chatRouter.get('/private/unread-counts', canReadChat, chatController.getPrivateUnreadCounts);
chatRouter.get('/private/:partnerId/messages', canReadChat, chatController.getPrivateMessages);
chatRouter.post('/private/:partnerId/messages', canWriteChat, chatController.createPrivateMessage);
chatRouter.post('/private/:partnerId/read', canReadChat, chatController.markPrivateConversationRead);

chatRouter.get('/groups', canReadChat, chatGroupsController.getGroups);
chatRouter.get('/groups/unread-counts', canReadChat, chatGroupsController.getUnreadCounts);
chatRouter.post('/groups', canWriteChat, chatGroupsController.createGroup);
chatRouter.patch('/groups/:id', canManageChat, chatGroupsController.patchGroup);
chatRouter.delete('/groups/:id', canManageChat, chatGroupsController.deleteGroup);
chatRouter.get('/groups/:id/messages', canReadChat, chatGroupsController.getMessages);
chatRouter.post('/groups/:id/messages', canWriteChat, chatGroupsController.createMessage);
chatRouter.post('/groups/:id/read', canReadChat, chatGroupsController.markGroupRead);
chatRouter.delete('/groups/:id/history', canManageChat, chatGroupsController.clearHistory);

chatRouter.get('/orders', canReadChat, orderChatController.getOrders);
chatRouter.get('/orders/unread-counts', canReadChat, orderChatController.getUnreadCounts);
chatRouter.get('/orders/:orderId/messages', canReadChat, orderChatController.getMessages);
chatRouter.post('/orders/:orderId/messages', canWriteChat, orderChatController.createMessage);
chatRouter.post('/orders/:orderId/typing', canWriteChat, orderChatController.notifyTyping);
chatRouter.post('/orders/:orderId/read', canReadChat, orderChatController.markAsRead);
chatRouter.delete('/orders/:orderId/messages/:messageId', canManageChat, orderChatController.deleteMessage);

export default chatRouter;
