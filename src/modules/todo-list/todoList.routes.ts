import { Router } from 'express';
import { requireModule } from '../../middleware/auth/access.middleware.js';
import { accessLevels } from '../../shared/constants/accessLevels.js';
import { modules } from '../../shared/constants/modules.js';
import { TodoListController } from './todoList.controller.js';

const canReadTodoList = requireModule([{ module: modules.todoList, level: accessLevels.read }]);
const canWriteTodoList = requireModule([{ module: modules.todoList, level: accessLevels.write }]);

const todoListRouter = Router();
const controller = new TodoListController();

todoListRouter.get('/users', canReadTodoList, controller.getUsers);
todoListRouter.get('/', canReadTodoList, controller.getTasks);
todoListRouter.post('/', canWriteTodoList, controller.createTask);
todoListRouter.get('/:id', canReadTodoList, controller.getTask);
todoListRouter.patch('/:id', canWriteTodoList, controller.patchTask);
todoListRouter.delete('/:id', canWriteTodoList, controller.deleteTask);

export default todoListRouter;
