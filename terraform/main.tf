# VortexPlay Infrastructure on AWS ECS
terraform {
  required_version = ">= 1.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# VPC and Networking
resource "aws_vpc" "vortexplay_vpc" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "vortexplay-vpc"
  }
}

resource "aws_internet_gateway" "vortexplay_igw" {
  vpc_id = aws_vpc.vortexplay_vpc.id

  tags = {
    Name = "vortexplay-igw"
  }
}

resource "aws_subnet" "public_subnet" {
  count             = 2
  vpc_id            = aws_vpc.vortexplay_vpc.id
  cidr_block        = "10.0.${count.index + 1}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  map_public_ip_on_launch = true

  tags = {
    Name = "vortexplay-public-subnet-${count.index + 1}"
  }
}

# ECS Cluster
resource "aws_ecs_cluster" "vortexplay_cluster" {
  name = "vortexplay-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }

  tags = {
    Name = "vortexplay-cluster"
  }
}

# ECS Task Definition
resource "aws_ecs_task_definition" "vortexplay_task" {
  family                   = "vortexplay"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = 512
  memory                   = 1024
  execution_role_arn       = aws_iam_role.ecs_execution_role.arn
  task_role_arn            = aws_iam_role.ecs_task_role.arn

  container_definitions = jsonencode([
    {
      name  = "vortexplay-frontend"
      image = "${var.aws_account_id}.dkr.ecr.${var.aws_region}.amazonaws.com/vortexplay:latest"
      
      portMappings = [
        {
          containerPort = 3000
          protocol      = "tcp"
        }
      ]

      environment = [
        {
          name  = "NODE_ENV"
          value = "production"
        },
        {
          name  = "DATABASE_URL"
          value = "postgresql://${var.db_username}:${var.db_password}@${aws_rds_cluster.vortexplay_db.endpoint}:5432/vortexplay"
        },
        {
          name  = "REDIS_URL"
          value = "redis://${aws_elasticache_replication_group.vortexplay_redis.primary_endpoint_address}:6379"
        }
      ]

      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = "/ecs/vortexplay"
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])

  tags = {
    Name = "vortexplay-task"
  }
}

# ECS Service
resource "aws_ecs_service" "vortexplay_service" {
  name            = "vortexplay-service"
  cluster         = aws_ecs_cluster.vortexplay_cluster.id
  task_definition = aws_ecs_task_definition.vortexplay_task.arn
  desired_count   = 2
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public_subnet[*].id
    security_groups  = [aws_security_group.ecs_sg.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.vortexplay_tg.arn
    container_name   = "vortexplay-frontend"
    container_port   = 3000
  }

  depends_on = [aws_lb_listener.vortexplay_listener]

  tags = {
    Name = "vortexplay-service"
  }
}

# RDS PostgreSQL Database
resource "aws_rds_cluster" "vortexplay_db" {
  cluster_identifier      = "vortexplay-db"
  engine                  = "aurora-postgresql"
  engine_version          = "13.7"
  database_name           = "vortexplay"
  master_username         = var.db_username
  master_password         = var.db_password
  backup_retention_period = 7
  preferred_backup_window = "07:00-09:00"
  db_subnet_group_name    = aws_db_subnet_group.vortexplay_db_subnet_group.name
  vpc_security_group_ids  = [aws_security_group.rds_sg.id]

  tags = {
    Name = "vortexplay-db"
  }
}

# ElastiCache Redis
resource "aws_elasticache_replication_group" "vortexplay_redis" {
  replication_group_id       = "vortexplay-redis"
  description                = "Redis cluster for VortexPlay caching"
  node_type                  = "cache.t3.micro"
  port                       = 6379
  parameter_group_name       = "default.redis7"
  num_cache_clusters         = 2
  subnet_group_name          = aws_elasticache_subnet_group.vortexplay_redis_subnet_group.name
  security_group_ids         = [aws_security_group.redis_sg.id]

  tags = {
    Name = "vortexplay-redis"
  }
}

# S3 Bucket for Video Storage
resource "aws_s3_bucket" "vortexplay_videos" {
  bucket = "vortexplay-videos-${random_string.bucket_suffix.result}"

  tags = {
    Name = "vortexplay-videos"
  }
}

resource "random_string" "bucket_suffix" {
  length  = 8
  special = false
  upper   = false
}

# Application Load Balancer
resource "aws_lb" "vortexplay_alb" {
  name               = "vortexplay-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb_sg.id]
  subnets            = aws_subnet.public_subnet[*].id

  tags = {
    Name = "vortexplay-alb"
  }
}

# Variables
variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "aws_account_id" {
  description = "AWS Account ID"
  type        = string
}

variable "db_username" {
  description = "Database username"
  type        = string
  default     = "vortex"
}

variable "db_password" {
  description = "Database password"
  type        = string
  sensitive   = true
}

# Data sources
data "aws_availability_zones" "available" {
  state = "available"
}

# Outputs
output "alb_dns_name" {
  description = "DNS name of the load balancer"
  value       = aws_lb.vortexplay_alb.dns_name
}

output "database_endpoint" {
  description = "RDS cluster endpoint"
  value       = aws_rds_cluster.vortexplay_db.endpoint
}

output "redis_endpoint" {
  description = "Redis cluster endpoint"
  value       = aws_elasticache_replication_group.vortexplay_redis.primary_endpoint_address
}
